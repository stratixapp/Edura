/** Shown instead of a blank page when the Supabase connection values are missing. */
export function SetupHelp() {
  return <main className="page"><b className="logo">EDURA</b><h1>Connect your Supabase project</h1>
    <p className="mut">The app cannot start yet because it does not know which Supabase project to use.</p>
    <ol style={{paddingLeft: 20, lineHeight: 1.8}}>
      <li>In the project folder (the one containing <code>package.json</code>) create a file named exactly <code>.env</code></li>
      <li>Put these three lines in it, with your own values from Supabase, Project Settings, API:
        <pre className="card" style={{overflowX: 'auto', fontSize: 12}}>{`VITE_SUPABASE_URL=https://xxxx.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-public-key
VITE_SITE_URL=http://localhost:5173`}</pre></li>
      <li>No quotes and no spaces around the equals sign. Use the <b>anon / publishable</b> key, never the service_role key.</li>
      <li>Stop the dev server (Ctrl+C) and start it again with <code>npm run dev</code>. Vite reads <code>.env</code> only when it starts.</li>
      <li>Make sure the SQL files in <code>supabase/migrations</code> (0001 to 0009) have been run in the Supabase SQL editor.</li></ol></main>
}
