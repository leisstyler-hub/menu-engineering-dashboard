-- Local candidate only. Requires specific production migration approval.
BEGIN;
CREATE TABLE IF NOT EXISTS public.menu_intelligence_reference_cache (
  id text PRIMARY KEY CHECK (id='public-market-trends'),
  snapshot jsonb,
  last_attempt_at timestamptz,
  last_success_at timestamptz,
  claim_token uuid,
  status text NOT NULL DEFAULT 'not-checked' CHECK (status IN ('not-checked','checking','current','failed')),
  CHECK (snapshot IS NULL OR (jsonb_typeof(snapshot)='object' AND snapshot->>'schemaVersion'='1'))
);
ALTER TABLE public.menu_intelligence_reference_cache ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.menu_intelligence_reference_cache FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.menu_intelligence_reference_cache FROM PUBLIC,anon,authenticated;
INSERT INTO public.menu_intelligence_reference_cache(id) VALUES('public-market-trends') ON CONFLICT DO NOTHING;
CREATE OR REPLACE FUNCTION public.read_market_reference_cache() RETURNS jsonb
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
  SELECT jsonb_build_object('snapshot',snapshot,'lastAttemptAt',last_attempt_at,'lastSuccessfulAt',last_success_at,'status',status)
  FROM public.menu_intelligence_reference_cache WHERE id='public-market-trends';
$$;
CREATE OR REPLACE FUNCTION public.claim_market_reference_refresh(p_token uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE claimed boolean;
BEGIN
  IF p_token IS NULL THEN RAISE EXCEPTION 'Claim token required'; END IF;
  -- Atomic row update, including across server instances. One attempt per UTC day.
  UPDATE public.menu_intelligence_reference_cache
    SET last_attempt_at=now(),claim_token=p_token,status='checking'
    WHERE id='public-market-trends'
      AND (last_attempt_at IS NULL OR last_attempt_at < date_trunc('day',now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC');
  claimed:=FOUND;
  RETURN jsonb_build_object('claimed',claimed);
END;
$$;
CREATE OR REPLACE FUNCTION public.finish_market_reference_refresh(p_token uuid,p_snapshot jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE saved boolean;
BEGIN
  IF p_snapshot IS NOT NULL AND (jsonb_typeof(p_snapshot)<>'object' OR p_snapshot->>'schemaVersion' IS DISTINCT FROM '1' OR jsonb_typeof(p_snapshot->'series') IS DISTINCT FROM 'array' OR jsonb_typeof(p_snapshot->'outlook') IS DISTINCT FROM 'array') THEN RAISE EXCEPTION 'Invalid reference snapshot'; END IF;
  UPDATE public.menu_intelligence_reference_cache
    SET snapshot=COALESCE(p_snapshot,snapshot),
        last_success_at=CASE WHEN p_snapshot IS NULL THEN last_success_at ELSE now() END,
        status=CASE WHEN p_snapshot IS NULL THEN 'failed' ELSE 'current' END,
        claim_token=NULL
    WHERE id='public-market-trends' AND claim_token=p_token;
  saved:=FOUND;
  RETURN jsonb_build_object('saved',saved);
END;
$$;
REVOKE ALL ON FUNCTION public.read_market_reference_cache() FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.claim_market_reference_refresh(uuid) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.finish_market_reference_refresh(uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.read_market_reference_cache() TO service_role;
GRANT EXECUTE ON FUNCTION public.claim_market_reference_refresh(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.finish_market_reference_refresh(uuid,jsonb) TO service_role;
COMMIT;
