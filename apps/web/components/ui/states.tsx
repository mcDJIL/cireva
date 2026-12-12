import type { ReactNode } from "react";
import { Button } from "./button";
import { Badge, Card } from "./card";

export function EmptyState({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
 return <div className="ui-state"><p className="ui-state-title">{title}</p><p className="ui-muted">{description}</p>{action}</div>;
}
export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
 return <div className="ui-state" role="alert"><p className="ui-state-title">Data belum dapat dimuat</p><p className="ui-muted">{message}</p>{onRetry ? <div><Button variant="secondary" onClick={onRetry}>Coba lagi</Button></div> : null}</div>;
}
type MetricProps = { label: string; scope: string; isDemo?: boolean } & (
 { state: "ready"; value: ReactNode } | { state: "loading" } | { state: "empty"; message: string } | { state: "error"; message: string; onRetry?: () => void }
);
export function MetricCard(props: MetricProps) {
 return <Card aria-busy={props.state === "loading" || undefined}>
  <div className="ui-actions"><h2>{props.label}</h2>{props.isDemo ? <Badge tone="demo">Simulasi</Badge> : null}</div>
  {props.state === "ready" ? <p className="ui-metric-value">{props.value}</p> : props.state === "loading" ? <><span className="ui-skeleton" aria-hidden="true" /><p role="status" className="sr-only">Memuat {props.label}</p></> : props.state === "error" ? <ErrorState message={props.message} onRetry={props.onRetry} /> : <EmptyState title="Belum ada data" description={props.message} />}
  <p className="ui-field-hint">{props.scope}</p>
 </Card>;
}
export function DataTable({ caption, children }: { caption: string; children: ReactNode }) {
 return <div className="ui-table-region" role="region" aria-label={caption} tabIndex={0}><table className="ui-table"><caption>{caption}</caption>{children}</table></div>;
}
