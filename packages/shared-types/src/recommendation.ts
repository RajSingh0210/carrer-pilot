/** REINFORCE and CATCH_UP can change the roadmap. The others point to a page. */
export type RecommendationKind = "REINFORCE" | "CATCH_UP" | "REBUILD" | "PACE" | "MEASURE";

export type TaskChange = {
  type: "ADD" | "MOVE" | "SHORTEN" | "SKIP";
  title: string;
  date: string;
  minutes: number;
  /** The date before a move. */
  fromDate: string | null;
};

export type Recommendation = {
  /** Changes whenever the evidence or the proposed changes do. */
  id: string;
  kind: RecommendationKind;
  title: string;
  reason: string;
  evidence: string[];
  skills: { slug: string; name: string }[];
  /** Empty when there is nothing to apply. */
  changes: TaskChange[];
};

export type RecommendationsResponse = { recommendations: Recommendation[] };
