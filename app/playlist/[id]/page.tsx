import { permanentRedirect } from "next/navigation";

/*
  An old address for a playlist. The page that lived here was an early draft
  that called a developer's own machine and could not work on the live site.
  Playlists live at /library/playlist/<id>.
*/
export default async function OldPlaylistAddress({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  permanentRedirect(`/library/playlist/${encodeURIComponent(id)}`);
}
