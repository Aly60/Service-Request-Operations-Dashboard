export const statuses = ["Pending", "Accepted", "Completed", "Cancelled"] as const;
export type RequestStatus = (typeof statuses)[number];
export type ProviderStatus = "Available" | "Busy";
export type Coordinate = { Latitude: number; Longitude: number };
export type ServiceRequest = {
  Id: string;
  Customer: string;
  ProviderId: string | null;
  ProviderName: string | null;
  Status: RequestStatus;
  Pickup: Coordinate;
  Destination: Coordinate;
  CreatedAt: string;
  UpdatedAt: string;
  Version: number;
};
export type Provider = {
  Id: string;
  Name: string;
  Status: ProviderStatus;
  Location: Coordinate;
  LastLocationUpdate: string;
  Version: number;
};
export type SortField = "Id" | "Customer" | "ProviderName" | "Status" | "CreatedAt" | "UpdatedAt";
export const sortFields: SortField[] = ["Id", "Customer", "ProviderName", "Status", "CreatedAt", "UpdatedAt"];
export type ListParams = {
  search: string;
  status: RequestStatus | "All";
  sort: SortField;
  direction: "asc" | "desc";
  page: number;
  pageSize: number;
};
export type RequestPage = {
  Items: ServiceRequest[];
  Page: number;
  PageSize: number;
  Total: number;
  TotalPages: number;
};
export type Counts = Record<RequestStatus, number>;
type EventBase = { EventId: string; EntityId: string; Timestamp: string; Sequence: number };
export type OperationsEvent = EventBase & (
  | { EntityType: "Provider"; Data: Provider }
  | { EntityType: "Request"; Data: ServiceRequest }
);
export type Snapshot = { Requests: ServiceRequest[]; Providers: Provider[]; Counts: Counts; Cursor: number; Generation: number };
export type EventBatch = { Events: OperationsEvent[]; Cursor: number; Generation: number; ResetRequired: boolean };
export type ApiError = { Message: string };

export const userRoles = ["Operations Admin", "Read-only Viewer"] as const;
export type UserRole = (typeof userRoles)[number];

export type AuthUser = {
  Id: string;
  Email: string;
  Name: string;
  Role: UserRole;
};

export type SessionInfo = {
  User: AuthUser;
  ExpiresAt: string;
};

export type LoginRequest = {
  Email: string;
  Password: string;
};
