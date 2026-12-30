import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@solidjs/testing-library";
import { MemoryRouter, Route, createMemoryHistory } from "@solidjs/router";
import { QueryClient, QueryClientProvider } from "@tanstack/solid-query";
import DirectEventDetail from "./DirectEventDetail";
import type { Event } from "~/lib/sentry-types";

function makeEvent(eventId: string): Event {
  return {
    id: 1,
    event_id: eventId,
    project_id: 1,
    issue_id: 1,
    timestamp: "2026-12-30T10:00:00Z",
    received_at: "2026-12-30T10:00:00Z",
    level: "error",
    platform: "rust",
    release: null,
    environment: "production",
    transaction_name: null,
    trace_id: null,
    message: null,
    title: "Test event from alert link",
    exception_values: null,
    stacktrace_functions: null,
    data: "{}",
  };
}

function renderAt(path: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const history = createMemoryHistory();
  history.set({ value: path, scroll: false, replace: false });
  return render(() => (
    <QueryClientProvider client={queryClient}>
      <MemoryRouter history={history}>
        <Route path="/events/:eventId" component={DirectEventDetail} />
      </MemoryRouter>
    </QueryClientProvider>
  ));
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test.each([
  ["hex event id", "6f2a9c1d4b7e4f0a8c3d5e6f7a8b9c0d"],
  ["numeric row id", "42"],
])("loads an event from a direct alert deep link (%s)", async (_label, eventId) => {
  const event = makeEvent(eventId);
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = input.toString();
    const body = url.endsWith("/attachments") ? [] : event;
    return new Response(JSON.stringify(body), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  });
  vi.stubGlobal("fetch", fetchMock);

  renderAt(`/events/${eventId}`);

  await waitFor(() => {
    expect(screen.getByText("Test event from alert link")).toBeTruthy();
  });
  expect(screen.getByText(`ID: ${eventId}`)).toBeTruthy();
  expect(fetchMock.mock.calls.map(([input]) => input.toString())).toContain(
    `/api/internal/events/${eventId}`,
  );
});

test("shows an error state when the linked event does not exist", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () =>
      new Response(JSON.stringify({ error: "not found" }), {
        status: 404,
        headers: { "Content-Type": "application/json" },
      }),
    ),
  );

  renderAt("/events/missing-event-id");

  await waitFor(() => {
    expect(screen.getByRole("alert")).toBeTruthy();
    expect(screen.getByText(/API Error 404/)).toBeTruthy();
  });
});
