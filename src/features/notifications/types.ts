export type Image2Notification = {
  id: string;
  title: string;
  description: string;
  type: "system" | "generation" | "capture" | "billing" | "update";
  read: boolean;
  createdAt: string;
  actionLabel?: string;
  actionRoute?: string;
};
