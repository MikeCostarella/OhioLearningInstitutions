/** Footer strip: data year, copyright, and when this build was produced. */
export default function Footer() {
  const build = new Date(__BUILD_TIME__);
  const stamp = build.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZoneName: 'short',
  });
  return (
    <div id="footer">
      <span id="data-date" title="Enrollment figures are Fall 2024 headcounts">Enrollment data: Fall 2024</span>
      <span id="copyright">© 2026 Costarella Innovations, LLC. All rights reserved.</span>
      <span id="build-time" title={`When this version of the app was built (${build.toISOString()})`}>Build: {stamp}</span>
    </div>
  );
}
