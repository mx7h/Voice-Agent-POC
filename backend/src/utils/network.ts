import { isIPv6 } from "net";

/**
 * What limits count for an address. An internet connection gets one IPv4
 * address, but billions of IPv6 addresses: those share the first four groups.
 */
export const networkOf = (address: string) => {
  // Also leaves alone an IPv4 address written as IPv6 (`::ffff:203.0.113.7`).
  if (!isIPv6(address) || address.includes(".")) return address;

  const [head, tail] = address.toLowerCase().split("::");
  const groups = head ? head.split(":") : [];

  // `::` stands for as many zero groups as are missing.
  if (tail !== undefined) {
    const end = tail ? tail.split(":") : [];

    groups.push(...Array<string>(8 - groups.length - end.length).fill("0"), ...end);
  }

  return groups
    .slice(0, 4)
    .map((group) => parseInt(group, 16).toString(16))
    .join(":");
};
