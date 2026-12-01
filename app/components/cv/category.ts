import {
  Briefcase01Icon,
  ChefHatIcon,
  CodeIcon,
  Coffee01Icon,
  CustomerService01Icon,
  DeliveryTruck01Icon,
  File01Icon,
  Folder01Icon,
  Hospital01Icon,
  Megaphone01Icon,
  Money03Icon,
  Mortarboard01Icon,
  ShoppingBag01Icon,
} from "@hugeicons/core-free-icons";
import type { IconSvgElement } from "@hugeicons/react";

export const CATEGORIES: { label: string; icon: IconSvgElement }[] = [
  { label: "Tech", icon: CodeIcon },
  { label: "Retail", icon: ShoppingBag01Icon },
  { label: "Hospitality", icon: Coffee01Icon },
  { label: "Customer service", icon: CustomerService01Icon },
  { label: "Healthcare", icon: Hospital01Icon },
  { label: "Finance", icon: Money03Icon },
  { label: "Education", icon: Mortarboard01Icon },
  { label: "Admin", icon: Folder01Icon },
];

const MATCHERS: [RegExp, IconSvgElement][] = [
  [/tech|software|develop|engineer|\bit\b|data|web|code/, CodeIcon],
  [/retail|shop|store|sales/, ShoppingBag01Icon],
  [/kitchen|chef|cook/, ChefHatIcon],
  [/hospitality|barista|caf|restaurant|hotel|bar\b|waiter/, Coffee01Icon],
  [/customer|service|support|call/, CustomerService01Icon],
  [/health|care|nurs|medic|clinic/, Hospital01Icon],
  [/financ|account|bank|money/, Money03Icon],
  [/educat|teach|school|tutor|academ/, Mortarboard01Icon],
  [/admin|office|reception|assistant/, Folder01Icon],
  [/logistic|warehouse|deliver|driv/, DeliveryTruck01Icon],
  [/market|media|social/, Megaphone01Icon],
];

export function categoryIcon(category: string | null): IconSvgElement {
  if (!category) return File01Icon;
  const text = category.toLowerCase();
  return MATCHERS.find(([pattern]) => pattern.test(text))?.[1] ?? Briefcase01Icon;
}
