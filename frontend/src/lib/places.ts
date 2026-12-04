/** A chosen place. Places come from the server's geocoder; none are typed into the app. */
export interface LocationPoint {
  lat: number;
  lon: number;
  label: string;
}

/** "Race Course, Gopalapuram, Coimbatore" reads as a name and its surroundings. */
export function splitLabel(label: string): [title: string, rest: string] {
  const [title, ...rest] = label.split(',');
  return [title.trim(), rest.join(',').trim()];
}
