// Single source of truth lives with the Edge Function so the app and the
// sender can never disagree about categories/quiet hours.
export * from "../../supabase/functions/_shared/pushPreferences";
