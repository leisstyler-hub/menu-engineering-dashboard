import release from '../fixtures/shipping-report-release.json' with {type:'json'};
export const reportFeedFixture={status:'current',lastSuccessfulAt:release.collectedAt,releases:[release]};
