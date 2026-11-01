import { describe, it, expect } from 'vitest';
import {
  canTransition,
  transitionReport,
  type ReportDraft,
} from '@roadsense/shared';

describe('Report Lifecycle State Machine', () => {
  const dummyDraft: ReportDraft = {
    id: 'test-draft-1',
    image: null,
    location: null,
    analysis: null,
    analysisMeta: null,
    routing: null,
    duplicate: null,
    complaint: null,
    submission: null,
    status: 'created',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  it('allows valid transition: created -> image_ready', () => {
    expect(canTransition('created', 'image_ready')).toBe(true);
    const updated = transitionReport(dummyDraft, 'image_ready');
    expect(updated.status).toBe('image_ready');
  });

  it('allows valid transition: image_ready -> location_ready', () => {
    expect(canTransition('image_ready', 'location_ready')).toBe(true);
    const draft: ReportDraft = { ...dummyDraft, status: 'image_ready' };
    const updated = transitionReport(draft, 'location_ready');
    expect(updated.status).toBe('location_ready');
  });

  it('allows valid transition: image_ready -> unrouted', () => {
    expect(canTransition('image_ready', 'unrouted')).toBe(true);
    const draft: ReportDraft = { ...dummyDraft, status: 'image_ready' };
    const updated = transitionReport(draft, 'unrouted');
    expect(updated.status).toBe('unrouted');
  });

  it('allows valid transition: location_ready -> analysing', () => {
    expect(canTransition('location_ready', 'analysing')).toBe(true);
    const draft: ReportDraft = { ...dummyDraft, status: 'location_ready' };
    const updated = transitionReport(draft, 'analysing');
    expect(updated.status).toBe('analysing');
  });

  it('allows valid transition: unrouted -> analysing', () => {
    expect(canTransition('unrouted', 'analysing')).toBe(true);
    const draft: ReportDraft = { ...dummyDraft, status: 'unrouted' };
    const updated = transitionReport(draft, 'analysing');
    expect(updated.status).toBe('analysing');
  });

  it('allows valid transition: analysed -> routing -> routed', () => {
    expect(canTransition('analysed', 'routing')).toBe(true);
    const draft1: ReportDraft = { ...dummyDraft, status: 'analysed' };
    const routingDraft = transitionReport(draft1, 'routing');
    expect(routingDraft.status).toBe('routing');

    expect(canTransition('routing', 'routed')).toBe(true);
    const routedDraft = transitionReport(routingDraft, 'routed');
    expect(routedDraft.status).toBe('routed');
  });

  it('allows valid transition: routing -> unrouted', () => {
    expect(canTransition('routing', 'unrouted')).toBe(true);
    const draft: ReportDraft = { ...dummyDraft, status: 'routing' };
    const updated = transitionReport(draft, 'unrouted');
    expect(updated.status).toBe('unrouted');
  });

  it('rejects impossible transition: created -> submitted_by_user', () => {
    expect(canTransition('created', 'submitted_by_user')).toBe(false);
    expect(() => {
      transitionReport(dummyDraft, 'submitted_by_user');
    }).toThrow(/Illegal report state transition/);
  });

  it('rejects impossible transition: created -> analysing without image', () => {
    expect(canTransition('created', 'analysing')).toBe(false);
    expect(() => {
      transitionReport(dummyDraft, 'analysing');
    }).toThrow(/Illegal report state transition/);
  });

  it('rejects impossible transition: reference_recorded to another active status', () => {
    expect(canTransition('reference_recorded', 'created')).toBe(false);
    expect(canTransition('reference_recorded', 'analysing')).toBe(false);
  });

  it('allows accountable closure transitions: submitted_by_user -> resolution_submitted -> resolved', () => {
    expect(canTransition('submitted_by_user', 'resolution_submitted')).toBe(true);
    expect(canTransition('resolution_submitted', 'resolved')).toBe(true);
    expect(canTransition('resolution_submitted', 'rejected_closure')).toBe(true);
    expect(canTransition('rejected_closure', 'resolution_submitted')).toBe(true);
    expect(canTransition('resolved', 'created')).toBe(false);
    expect(canTransition('resolved', 'submitted_by_user')).toBe(false);
  });
});
