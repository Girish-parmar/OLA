import { useQuery } from "@tanstack/react-query";
import { getVideoUsage } from "../services/usage";

export const useVideoUsage = () => useQuery({ queryKey: ["reports", "video-usage"], queryFn: getVideoUsage, retry: false });
