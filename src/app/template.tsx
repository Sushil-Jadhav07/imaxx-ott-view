/** Page change: the new page fades in over 200ms (opacity only). */
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="imx-page">{children}</div>;
}
