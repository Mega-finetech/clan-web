import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: Request, { params }: { params: { clanId: string } }) {
  const { clanId } = params;

  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const { data: membership } = await supabase
      .from("memberships")
      .select("id")
      .eq("clan_id", clanId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (!membership) {
      return NextResponse.json({ error: "You are not a member of this Clan." }, { status: 403 });
    }

    const formData = await request.formData();
    const audioFile = formData.get("audio") as File | null;
    const durationRaw = formData.get("duration");

    if (!audioFile || !audioFile.size) {
      return NextResponse.json({ error: "Audio file is required." }, { status: 400 });
    }

    const duration = typeof durationRaw === "string" ? parseInt(durationRaw, 10) : 0;

    if (audioFile.size > 10 * 1024 * 1024) {
      return NextResponse.json({ error: "Audio must be 10MB or smaller." }, { status: 400 });
    }

    const safeName = `voice-${Date.now()}.webm`;
    const filePath = `${clanId}/${user.id}/${safeName}`;

    const { error: uploadError } = await supabase.storage.from("voice-notes").upload(filePath, audioFile, {
      contentType: audioFile.type || "audio/webm",
      upsert: false
    });

    if (uploadError) {
      return NextResponse.json({ error: uploadError.message }, { status: 500 });
    }

    const { error: insertError } = await supabase.from("messages").insert({
      clan_id: clanId,
      sender_id: user.id,
      content: null,
      media_url: filePath,
      media_type: "audio",
      duration,
      file_size: audioFile.size
    });

    if (insertError) {
      await supabase.storage.from("voice-notes").remove([filePath]);
      return NextResponse.json({ error: insertError.message }, { status: 500 });
    }

    return NextResponse.json({ url: filePath, duration });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Something went wrong.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
