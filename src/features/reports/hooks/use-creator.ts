import { useQuery } from "@tanstack/react-query";
import { getCreatorHome, listStudents } from "../services/creator";

export const useCreatorHome = () => useQuery({ queryKey: ["reports", "creator"], queryFn: getCreatorHome });
export const useStudents = (courseId: string, page: number) => useQuery({ queryKey: ["reports", "students", courseId, page], queryFn: () => listStudents(courseId, page) });
