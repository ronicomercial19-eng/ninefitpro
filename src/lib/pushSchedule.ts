// Single source of truth lives with the Edge Functions so the app, the
// scheduler and the tests can never disagree about slots/anti-spam.
export * from "../../supabase/functions/_shared/pushSchedule";
