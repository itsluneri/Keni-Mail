import type { StaticImageData } from "next/image";
import cloudflare from "@/assets/mail/cloudflare.svg";
import gmail from "@/assets/mail/gmail.svg";
import icloud from "@/assets/mail/icloud.svg";
import outlook from "@/assets/mail/outlook.svg";

// The invented inbox that the pictures of the app show. The first ones are unread
export const MAILS: [string, string, string, StaticImageData][] = [
  ["Nora Becker", "Lunch on Thursday?", "11:42", gmail],
  ["Jonas Keller", "The new logo, second try", "10:15", cloudflare],
  ["Mara Lindt", "Photos from the weekend", "9:58", icloud],
  ["Dr. Hofer", "Your appointment on Friday", "9:20", gmail],
  ["City library", "Two books are due next week", "8:47", outlook],
  ["Tax office", "We received your documents", "Mon", gmail],
];
export const UNREAD = 3;
