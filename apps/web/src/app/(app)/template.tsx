import type { ReactNode } from "react";

/** A template is made again for every page, so each one fades in. */
const AppTemplate = ({ children }: { children: ReactNode }) => <div className="animate-page">{children}</div>;

export default AppTemplate;
