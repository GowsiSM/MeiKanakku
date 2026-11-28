import { createContext, useCallback, useContext, useState, type ReactNode } from "react";

const A = createContext<(msg: string, assertive?: boolean) => void>(() => undefined);
export const useAnnounce = () => useContext(A);

/** Screen-reader live regions. Every state change in the solving flow is announced here. */
export function AnnouncerProvider({ children }: { children: ReactNode }) {
  const [polite, setPolite] = useState("");
  const [assertive, setAssertive] = useState("");
  const announce = useCallback((msg: string, hard = false) => {
    const set = hard ? setAssertive : setPolite;
    set(""); window.setTimeout(() => set(msg), 40); // re-trigger identical messages
  }, []);
  return (
    <A.Provider value={announce}>
      {children}
      <div className="sr-only-live" role="status" aria-live="polite" aria-atomic="true">{polite}</div>
      <div className="sr-only-live" role="alert" aria-live="assertive" aria-atomic="true">{assertive}</div>
    </A.Provider>
  );
}
