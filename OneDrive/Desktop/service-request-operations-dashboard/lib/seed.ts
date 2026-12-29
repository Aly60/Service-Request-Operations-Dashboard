import { statuses, type Coordinate, type Provider, type ServiceRequest } from "./domain";

const providerNames = ["Atlas Mobility", "Cedar Transport", "Harbor Transit", "Lumen Services", "Northstar Ride", "Vista Mobility"];
const customers = ["Mira Lane", "Owen Vale", "Nadia Reed", "Eli Morgan", "Lina Brooks", "Theo West", "Sara Quinn", "Ari Wells", "Leah Stone"];
const locations: Coordinate[] = [
  { Latitude: 30.065, Longitude: 31.235 }, { Latitude: 30.042, Longitude: 31.259 },
  { Latitude: 30.079, Longitude: 31.275 }, { Latitude: 30.027, Longitude: 31.222 },
  { Latitude: 30.055, Longitude: 31.296 }, { Latitude: 30.086, Longitude: 31.218 },
];

export function createSeed(now: number): { Requests: ServiceRequest[]; Providers: Provider[] } {
  const iso = (offset: number) => new Date(now - offset).toISOString();
  const Providers: Provider[] = providerNames.map((Name, i) => ({
    Id: `PR-${201 + i}`, Name, Status: i % 3 === 1 ? "Busy" : "Available",
    Location: { ...locations[i] }, LastLocationUpdate: iso(i === 5 ? 180_000 : (i + 1) * 5_000), Version: 0,
  }));
  const Requests: ServiceRequest[] = Array.from({ length: 36 }, (_, i) => {
    const Status = statuses[i % statuses.length];
    const provider = Status === "Pending" ? null : Providers[i % Providers.length];
    return {
      Id: `SR-${1001 + i}`, Customer: `${customers[i % customers.length]}${i >= 9 ? ` ${String.fromCharCode(65 + Math.floor(i / 9) - 1)}.` : ""}`,
      ProviderId: provider?.Id ?? null, ProviderName: provider?.Name ?? null, Status,
      Pickup: { ...locations[(i + 1) % locations.length] },
      Destination: { ...locations[(i + 3) % locations.length] },
      CreatedAt: iso((i + 1) * 17 * 60_000), UpdatedAt: iso((i + 1) * 11 * 60_000), Version: 0,
    };
  });
  return { Requests, Providers };
}
