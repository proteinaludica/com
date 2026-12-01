export type Project = {
  id: string;
  owner_id: string | null;
  name: string;
  address: string | null;
  listing_url: string | null;
  price_eur: number | null;
  notes: string | null;
  prices?: unknown; // trabalhos e preços por m² (ver lib/geometry/obra.ts)
  created_at: string;
  updated_at: string;
};

export type Plan = {
  id: string;
  project_id: string;
  owner_id: string | null;
  floor_name: string;
  position: number;
  source_path: string | null;
  source_name: string | null;
  source_page: number | null;
  image_path: string | null;
  image_w: number | null;
  image_h: number | null;
  scale_x_px_per_m: number | null;
  scale_y_px_per_m: number | null;
  calib: unknown;
  declared_total_m2: number | null;
  ceiling_h?: number | null; // pé direito do piso (m)
  created_at: string;
  updated_at: string;
};
