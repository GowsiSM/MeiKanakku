import { useEffect, useState } from "react";
import { Shell } from "./components/Shell";
import { AnnouncerProvider } from "./components/Announcer";
import { Home } from "./pages/Home";
import { Solve } from "./pages/Solve";
import { MyWork } from "./pages/MyWork";
import { SettingsPage } from "./pages/Settings";
import { ReportView, VerificationPage } from "./pages/Report";
import { TeacherOverview, TeacherPatterns, TeacherSubmissions, useTeacherAuth } from "./pages/Teacher";

const read = () => window.location.hash.replace(/^#/, "") || "/";

function Teacher({ route }: { route: string }) {
  const { ok, checked, gate } = useTeacherAuth();
  const [authed, setAuthed] = useState(false);
  useEffect(() => setAuthed(ok), [ok]);
  if (!checked) return <p role="status" className="mt-8 text-muted">…</p>;
  if (!authed) return gate;
  const m = route.match(/^\/teacher\/([a-f0-9]{6,})$/);
  if (m) return <ReportView id={m[1]} teacher />;
  if (route === "/teacher/submissions") return <TeacherSubmissions />;
  if (route === "/teacher/patterns") return <TeacherPatterns />;
  return <TeacherOverview />;
}

export default function App() {
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const on = () => { setRoute(read()); window.scrollTo(0, 0); document.getElementById("main")?.focus({ preventScroll: true }); };
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);

  const solve = route.match(/^\/solve(?:\/([a-f0-9]+))?$/);
  const report = route.match(/^\/report\/([a-f0-9]+)$/);
  const verify = route.match(/^\/verify\/([a-f0-9]+)$/);
  const teacher = route.startsWith("/teacher");

  let page;
  if (teacher) page = <Teacher route={route} />;
  else if (solve) page = <Solve id={solve[1]} />;
  else if (report) page = <ReportView id={report[1]} />;
  else if (verify) page = <VerificationPage id={verify[1]} />;
  else if (route.startsWith("/work")) page = <MyWork />;
  else if (route.startsWith("/settings")) page = <SettingsPage />;
  else page = <Home />;

  return (
    <AnnouncerProvider>
      <Shell route={route} teacher={teacher} immersive={!!solve?.[1]}>{page}</Shell>
    </AnnouncerProvider>
  );
}
