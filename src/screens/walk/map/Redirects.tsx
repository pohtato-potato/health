import { useEffect } from 'react';
import { go, useRoute } from '../../../router';

/** Old links to a city, #/postcard?c= and #/arrival?city=, open reaching it. Without a city, the map. */
function ToCity({ city }: { city: string | null }) {
  useEffect(() => go(city ? '/arrive' : '/map', city ? { c: city } : undefined, { replace: true }), [city]);
  return <div className="page" />;
}
export const PostcardRedirect = () => <ToCity city={useRoute().params.get('c')} />;
export const ArrivalRedirect = () => <ToCity city={useRoute().params.get('city') ?? 'Delhi'} />;
