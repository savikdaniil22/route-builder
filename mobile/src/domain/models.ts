export type Stop = {
  id: string;
  name: string;
  address: string;
  phone: string;
  packagesMax: number | null;
};

export type StopPhoto = {
  id: string;
  url: string | null;
  tag: string;
};

export type DraftStop = {
  stop: Stop;
  packages: number;
  instructions: string;
};

export type RoutePayload = {
  stops: { stop_id: string; packages: number; instructions: string }[];
};

export type Submission =
  | { status: 'editing'; retryAt?: number }
  | { status: 'submitting' | 'unknown'; payload: RoutePayload; retryAt?: number }
  | { status: 'error'; message: string; retryAt?: number }
  | { status: 'created'; routeId: string };

export type RouteDraft = {
  schemaVersion: 1;
  mode: 'one' | 'multi';
  stops: DraftStop[];
  submission: Submission;
};

export type CreatedRoute = {
  id: string;
  stops: RoutePayload['stops'];
  status: 'draft';
};
