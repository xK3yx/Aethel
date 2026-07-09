// Synced to Supabase in Phase 7 (table `reading_positions`); defined now because
// the schema shape is dictated by the offsets established in this phase, and a
// future Flutter app will read/write the same shape (see AETHEL_SPEC.md Appendix A).
export interface ReadingPosition {
  bookId: string;
  chapterIndex: number;
  /** Book-global char offset — see models/Book.ts. */
  charOffset: number;
  updatedAt: string; // ISO 8601 timestamp
}
