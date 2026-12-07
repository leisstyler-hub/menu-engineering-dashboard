-- Prepared only: independent review and specific schema activation approval required.
BEGIN;
CREATE TABLE IF NOT EXISTS public.market_report_runs (
 id text PRIMARY KEY CHECK(id='usda-shipping-trends'), token uuid, lease_until timestamptz,
 last_attempt_at timestamptz,last_success_at timestamptz,next_attempt_at timestamptz,
 status text NOT NULL DEFAULT 'not-checked' CHECK(status IN ('not-checked','checking','current','failed'))
);
CREATE TABLE IF NOT EXISTS public.market_report_releases (
 content_hash text PRIMARY KEY CHECK(content_hash ~ '^[a-f0-9]{64}$'),
 published_at date NOT NULL, collected_at timestamptz NOT NULL,
 snapshot jsonb NOT NULL CHECK(snapshot->>'sourceId'='usda-shipping-trends' AND snapshot->>'schemaVersion'='1')
);
ALTER TABLE public.market_report_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.market_report_runs FORCE ROW LEVEL SECURITY;
ALTER TABLE public.market_report_releases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.market_report_releases FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.market_report_runs,public.market_report_releases FROM PUBLIC,anon,authenticated;
INSERT INTO public.market_report_runs(id) VALUES('usda-shipping-trends') ON CONFLICT DO NOTHING;
CREATE OR REPLACE FUNCTION public.claim_market_report_refresh(p_token uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE claimed boolean;
BEGIN
 IF p_token IS NULL THEN RAISE EXCEPTION 'Token required'; END IF;
 UPDATE public.market_report_runs SET token=p_token,lease_until=now()+interval '5 minutes',last_attempt_at=now(),next_attempt_at=now()+interval '1 hour',status='checking'
 WHERE id='usda-shipping-trends' AND (lease_until IS NULL OR lease_until<now()) AND (next_attempt_at IS NULL OR next_attempt_at<=now());
 claimed:=FOUND;RETURN jsonb_build_object('claimed',claimed);
END;$$;
CREATE OR REPLACE FUNCTION public.finish_market_report_refresh(p_token uuid,p_snapshot jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 PERFORM 1 FROM public.market_report_runs WHERE id='usda-shipping-trends' AND token=p_token AND lease_until>now() FOR UPDATE;
 IF NOT FOUND THEN RETURN jsonb_build_object('saved',false); END IF;
 IF p_snapshot IS NOT NULL THEN
  IF p_snapshot->>'sourceId' IS DISTINCT FROM 'usda-shipping-trends' OR p_snapshot->>'schemaVersion' IS DISTINCT FROM '1' OR jsonb_typeof(p_snapshot->'rows') IS DISTINCT FROM 'array' OR octet_length(p_snapshot::text)>4000000 THEN RAISE EXCEPTION 'Invalid report'; END IF;
  INSERT INTO public.market_report_releases(content_hash,published_at,collected_at,snapshot) VALUES(p_snapshot->>'contentHash',(p_snapshot->>'publishedAt')::date,(p_snapshot->>'collectedAt')::timestamptz,p_snapshot) ON CONFLICT DO NOTHING;
 END IF;
 UPDATE public.market_report_runs SET token=NULL,lease_until=NULL,status=CASE WHEN p_snapshot IS NULL THEN 'failed' ELSE 'current' END,last_success_at=CASE WHEN p_snapshot IS NULL THEN last_success_at ELSE now() END,next_attempt_at=CASE WHEN p_snapshot IS NULL THEN now()+interval '1 hour' ELSE (date_trunc('day',now() AT TIME ZONE 'UTC')+interval '1 day 14 hours') AT TIME ZONE 'UTC' END WHERE id='usda-shipping-trends';
 RETURN jsonb_build_object('saved',true);
END;$$;
CREATE OR REPLACE FUNCTION public.read_market_reports() RETURNS jsonb
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 SELECT jsonb_build_object('status',r.status,'lastAttemptAt',r.last_attempt_at,'lastSuccessfulAt',r.last_success_at,'releases',COALESCE((SELECT jsonb_agg(snapshot ORDER BY published_at DESC,collected_at DESC) FROM (SELECT * FROM public.market_report_releases ORDER BY published_at DESC,collected_at DESC LIMIT 12) recent),'[]'::jsonb)) FROM public.market_report_runs r WHERE id='usda-shipping-trends';
$$;
REVOKE ALL ON FUNCTION public.claim_market_report_refresh(uuid),public.finish_market_report_refresh(uuid,jsonb),public.read_market_reports() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.claim_market_report_refresh(uuid),public.finish_market_report_refresh(uuid,jsonb),public.read_market_reports() TO service_role;
COMMIT;
