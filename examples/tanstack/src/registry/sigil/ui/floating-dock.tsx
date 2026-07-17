import {
  useState,
  type ButtonHTMLAttributes,
  type HTMLAttributes,
  type ReactNode,
} from "react";

export type FloatingDockRootProps = HTMLAttributes<HTMLDivElement>;
export type FloatingDockTriggerProps = ButtonHTMLAttributes<HTMLButtonElement>;
export type FloatingDockPanelProps = HTMLAttributes<HTMLElement> & {
  readonly actions?: ReactNode;
  readonly description?: ReactNode;
  readonly heading?: ReactNode;
};
export interface FloatingDockExpandProps
  extends ButtonHTMLAttributes<HTMLButtonElement> {
  readonly render?: ReactNode;
}

function Root({ children, className, ...props }: FloatingDockRootProps) {
  const [open, setOpen] = useState(true);
  return (
    <div className={["floating-dock", className].filter(Boolean).join(" ")} {...props}>
      <div className="floating-dock__anchor">
        <button
          aria-expanded={open}
          className="floating-dock__pin"
          onClick={() => setOpen((current) => !current)}
          type="button"
        >
          {open ? "Hide" : "Show"}
        </button>
        <div data-floating-dock-open={open}>{children}</div>
      </div>
    </div>
  );
}

function Trigger({
  children,
  className,
  type = "button",
  ...props
}: FloatingDockTriggerProps) {
  return (
    <button
      className={["floating-dock__trigger", className].filter(Boolean).join(" ")}
      type={type}
      {...props}
    >
      {children}
    </button>
  );
}

function Panel({
  actions,
  children,
  className,
  description,
  heading,
  ...props
}: FloatingDockPanelProps) {
  return (
    <section
      className={["floating-dock__panel", className].filter(Boolean).join(" ")}
      {...props}
    >
      <header className="floating-dock__header">
        <div>
          <h2>{heading}</h2>
          {description ? <p>{description}</p> : null}
        </div>
        {actions ? <div className="floating-dock__actions">{actions}</div> : null}
      </header>
      {children}
    </section>
  );
}

function Expand({ children, render, type = "button", ...props }: FloatingDockExpandProps) {
  return (
    <button type={type} {...props}>
      {children ?? render ?? "Open"}
    </button>
  );
}

export const FloatingDock = { Expand, Panel, Root, Trigger };
