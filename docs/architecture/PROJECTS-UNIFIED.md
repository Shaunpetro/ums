# Stage 10 Pre-Change Discussion: Unified Project Entity

**Path:** docs/architecture/PROJECTS-UNIFIED.md
**Status:** Draft — pending Shaunpetro sign-off
**Author:** Petro Malamule (Petro@ATG)
**Rules:** 15, 20
**Date:** 2026-12-11

---

## 1. Context

The current Projects pipeline treats every record as an executing project. In reality, VSC Mining operates a continuous arc: a job starts as an opportunity, moves into a tender, is won (or lost), then executes, delivers, and closes. Today, tender-phase data is being shoehorned into the `description` field as an `[Imported metadata]` block because there is no first-class tender storage.

Stage 10 builds the Tenders pipeline. Before we duplicate data model, we must decide whether Tenders and Projects are two entities or one entity in two phases.

## 2. The Decision

**One `Project` record, with `phase` and two phase-specific sub-objects (`tender`, `execution`).**

Every "job" for VSC Mining is one record with a lifecycle:

opportunity → tender → awarded → in_progress → review → delivered → closed
↘ cancelled

The Tenders board shows records where `phase ∈ ('opportunity', 'tender')`. The Projects board shows records where `phase ∈ ('awarded', 'in_progress', 'review', 'delivered', 'closed')`. Tasks, comments, documents, and invoices all attach to the root record — visible on both boards, tagged appropriately.

## 3. Full Schema

```typescript
interface Project {
    // Shared
    id: string;
    name: string;
    description: string;
    client_id: string;                     // FK to Client entity (DEC-071)
    owner_id: string;
    priority: 'low' | 'medium' | 'high';
    created_at: string;
    created_by: string;
    updated_at: string;
    archived: boolean;

    // Lifecycle phase
    phase:
        | 'opportunity'    // Identified, not bid
        | 'tender'         // Bid preparation / submitted / awaiting outcome
        | 'awarded'        // Won, contract signed, not mobilized
        | 'in_progress'    // Crews active
        | 'review'         // Delivery almost done
        | 'delivered'      // Handed over
        | 'closed'         // Final invoice paid
        | 'cancelled';     // Withdrawn / lost

    // Populated from `opportunity` through `awarded`. Null for internal projects.
    tender: {
        tracker_no: string;                    // VSC internal tracker
        reference: string;                     // Client's ref
        type: 'rfi' | 'rfp' | 'rfq' | 'eoi' | 'tender' | 'award';
        submission_date: string | null;        // ISO date, null until submitted
        closing_date: string | null;
        bid_amount: number | null;             // ZAR
        bid_notes: string;
        outcome: 'pending' | 'won' | 'lost' | 'withdrawn';
        outcome_date: string | null;
        competitors: string[];
        documents: string[];                   // S3 keys
    } | null;

    // Populated from `awarded` onwards. Null during pure tender phase.
    execution: {
        actual_start_date: string | null;
        target_end_date: string | null;
        actual_end_date: string | null;
        budget: number | null;                 // Internal cost budget
        contract_value: number | null;         // Client's payout to us
        retention_percent: number | null;      // Typically 5-10%
        project_manager_id: string;
        site_location: string;
    } | null;
}