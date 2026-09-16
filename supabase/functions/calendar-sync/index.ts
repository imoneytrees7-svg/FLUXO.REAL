// Inbound Google Calendar sync edge function.
// Called by the dashboard to pull events from the shop owner's Google Calendar
// and insert them as blocking slots in the google_calendar_events table.
//
// This function receives the shop's barbershop_id (resolved server-side from
// the authenticated user's session) and a list of Google Calendar events to
// sync. It deduplicates against existing inbound events.

import { createClient } from "npm:@supabase/supabase-js@2.58.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

    if (!supabaseUrl || !serviceRoleKey) {
      return new Response(
        JSON.stringify({ error: "Server not configured" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey);

    // Get the authenticated user from the JWT
    const authHeader = req.headers.get("Authorization") ?? "";
    const token = authHeader.replace("Bearer ", "");
    const { data: userData, error: userError } = await supabase.auth.getUser(token);

    if (userError || !userData.user) {
      return new Response(
        JSON.stringify({ error: "Unauthorized" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const userId = userData.user.id;

    // Resolve the user's barbershop
    const { data: shopData, error: shopError } = await supabase.rpc("get_my_barbershop", {}, {
      headers: { Authorization: authHeader },
    });

    if (shopError || !shopData || shopData.length === 0) {
      return new Response(
        JSON.stringify({ error: "No barbershop found for this user" }),
        { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const shopId = shopData[0].id;

    // Parse the incoming events from the request body
    const body = await req.json();
    const events: Array<{
      googleEventId: string;
      title: string;
      dateIso: string;
      startTime: string;
      endTime: string;
    }> = body.events ?? [];

    let inserted = 0;
    let skipped = 0;

    for (const evt of events) {
      // Check for duplicates: same shop, date, start_time, and inbound direction
      const { data: existing } = await supabase
        .from("google_calendar_events")
        .select("id")
        .eq("barbershop_id", shopId)
        .eq("date_iso", evt.dateIso)
        .eq("start_time", evt.startTime)
        .eq("sync_direction", "inbound")
        .maybeSingle();

      if (existing) {
        skipped += 1;
        continue;
      }

      const { error: insertError } = await supabase
        .from("google_calendar_events")
        .insert({
          barbershop_id: shopId,
          professional_id: "google-inbound",
          title: evt.title,
          date_iso: evt.dateIso,
          start_time: evt.startTime,
          end_time: evt.endTime,
          source: "google",
          sync_direction: "inbound",
        });

      if (insertError) {
        skipped += 1;
      } else {
        inserted += 1;
      }
    }

    void userId;

    return new Response(
      JSON.stringify({ inserted, skipped, total: events.length }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return new Response(
      JSON.stringify({ error: message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
