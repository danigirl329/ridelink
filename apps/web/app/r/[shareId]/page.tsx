import Recipient from "./recipient";
export const metadata = {
  title: "Shared ride | RideLink",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";
export default async function Shared({
  params,
}: {
  params: Promise<{ shareId: string }>;
}) {
  const { shareId } = await params;
  return <Recipient key={shareId} id={shareId} />;
}
