/*
 * Drishti Elements
 *
 * Copyright (c) 2026 Ashutosh Sinha <ajsinha@gmail.com>.
 * All rights reserved.
 *
 * PROPRIETARY.
 *
 * This file is the proprietary property of Ashutosh Sinha.
 * Copying, use, modification or distribution of this file, via any medium,
 * is not permitted except with the express prior written permission of the
 * copyright holder.
 *
 * See the LICENSE file in the root of this repository.
 */
/* drishti-inputs's approval part (the approval panel for a proposed change (lane T)); loaded beside the bundle by loadPart('drishti-inputs', 'approval') only when a page draws it. S0 stub: its lane fills it. */

/** The part's name. */
export const APPROVAL_PART = 'approval';

/* The approval panel (lane T). Contract: the hash is an opaque string given by the host and sent back unchanged, exactly as GuardedAction
   does; the edit step is a Form; the amendment diff is changes() + CodeDiff. No second form or diff. No host or domain word. */
