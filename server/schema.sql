-- Applied on every start, so each statement must be safe to repeat.
-- jsonb columns return exactly the value that was sent, whether text, number, list or object.

create table if not exists "Prospect" (
  "id" text primary key default gen_random_uuid()::text,
  "created_date" timestamptz not null default now(),
  "updated_date" timestamptz not null default now(),
  "customerName" text,
  "locationAddress" text,
  "ownerName" text,
  "phone" text,
  "email" text,
  "lat" double precision,
  "lng" double precision,
  "status" text,
  "pipelineStage" text,
  "systemSize" jsonb,
  "concerns" jsonb,
  "technicianNotes" text,
  "decisionReason" text,
  "externalId" text unique
);

create table if not exists "Lead" (
  "id" text primary key default gen_random_uuid()::text,
  "created_date" timestamptz not null default now(),
  "updated_date" timestamptz not null default now(),
  "prospectId" text,
  "stage" text,
  "qual" jsonb,
  "consultation" jsonb,
  "externalId" text unique
);

create table if not exists "Appointment" (
  "id" text primary key default gen_random_uuid()::text,
  "created_date" timestamptz not null default now(),
  "updated_date" timestamptz not null default now(),
  "customerName" text,
  "address" text,
  "date" text,
  "time" text,
  "durationMin" double precision,
  "lat" double precision,
  "lng" double precision,
  "notes" text,
  "done" boolean,
  "externalId" text unique
);

create table if not exists "Customer" (
  "id" text primary key default gen_random_uuid()::text,
  "created_date" timestamptz not null default now(),
  "updated_date" timestamptz not null default now(),
  "name" text,
  "phone" text,
  "externalId" text unique
);
