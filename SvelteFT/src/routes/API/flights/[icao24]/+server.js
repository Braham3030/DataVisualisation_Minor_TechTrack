

import { json } from '@sveltejs/kit'
import { env } from '$env/static/private'


const MOCK_AIRPORTS = [
    'EHAM', // Schiphol
    'EGLL', // Heathrow
    'LFPG', // Charles de Gaulle
    'EDDF', // Frankfurt
    'KJFK', // JFK New York
    'OMDB', // Dubai
    'WSSS', // Singapore
    'EBBR', // Brussel
    'LEMD'  // Madrid
];

const Auth_URL = 'https://auth.opensky-network.org/auth/realms/opensky-network/protocol/openid-connect/token';

let cachedToke = null;
let tokenExpiry = 0;

const routeCache = new Map();
const ROUTE_CACHE_DURATION = 5 * 60 * 1000; // Cache duration in milliseconds (5 minutes)

function getMockRoute(icao24) {
    // We gebruiken de icao24 code om "random" te kiezen, maar wel consistent
    // zodat als je de pagina herlaadt, hetzelfde vliegtuig dezelfde route houdt (optioneel).
    // Of gewoon volledig random:
    const depIndex = Math.floor(Math.random() * MOCK_AIRPORTS.length);
    let arrIndex = Math.floor(Math.random() * MOCK_AIRPORTS.length);
    
    // Zorg dat vertrek en aankomst niet hetzelfde zijn
    if (arrIndex === depIndex) {
        arrIndex = (arrIndex + 1) % MOCK_AIRPORTS.length;
    }

    return {
        estDepartureAirport: MOCK_AIRPORTS[depIndex],
        estArrivalAirport: MOCK_AIRPORTS[arrIndex]
    };
}

async function getAccessToken() {
    const now = Date.now();

    if (cachedToke && now < tokenExpiry - 60000) { // 1 minute buffer
        return cachedToke;
    }

    const response = await fetch(Auth_URL, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
            grant_type: 'client_credentials',
            client_id: env.CLIENT_ID,
            client_secret: env.CLIENT_SECRET
        })    
    });

    if (!response.ok) {
        throw new Error(`Failed to get OpenSky token! status: ${response.status}`);
    }

    const data = await response.json();
    cachedToke = data.access_token;
    tokenExpiry = now + (data.expires_in * 1000); // expires_in is in seconds

    return cachedToke;
}

export const GET = async ({ params, fetch}) => {
    const { icao24 } = params;
    const now = Date.now();

    const cached = routeCache.get(icao24);
    if (cached && now - cached.cachedAt < ROUTE_CACHE_TTL_MS) {
        return json(cached.data);
    }


const end = Math.floor(Date.now() / 1000);
const begin = end - 86400;

const flightStatUrl = `https://opensky-network.org/api/flights/aircraft?icao24=${icao24}&begin=${begin}&end=${end}`;




try {
		// CHANGED: Call getAccessToken() instead of doing the token fetch right here
		const accessToken = await getAccessToken(fetch);

		const flightResponse = await fetch(flightStatUrl, {
			headers: { Authorization: `Bearer ${accessToken}` },
			// ADDED: Stop waiting after 10 seconds if OpenSky hangs
			signal: AbortSignal.timeout(10_000)
		});

		if (!flightResponse.ok) {
			console.log(`Flight API error: ${flightResponse.status}`);
			return json({ estArrivalAirport: null, estDepartureAirport: null });
		}

		const data = await flightResponse.json();
		// CHANGED: Store the answer in a variable so we can save it in routeCache before returning
		let result = { estArrivalAirport: null, estDepartureAirport: null };

		if (data && data.length > 0) {
			data.sort((a, b) => b.firstSeen - a.firstSeen);
			const currentFlight = data[0];
			result = {
				estArrivalAirport: currentFlight.estArrivalAirport || 'Unknown',
				estDepartureAirport: currentFlight.estDepartureAirport || 'Unknown'
			};
		}

		// ADDED: Save this plane's route in memory for 5 minutes
		routeCache.set(icao24, { data: result, cachedAt: now });
		return json(result);
	} catch (error) {
		console.error('Error fetching flight stats:', error);
		return json(getMockRoute(icao24));
	}







// try {

//     const tokenResponse = await fetch("https://auth.opensky-network.org/auth/realms/opensky-network/protocol/openid-connect/token", {
//     method: 'POST',
//     headers: {
//         'Content-Type': 'application/x-www-form-urlencoded'
//     },

//     body: new URLSearchParams({
//         grant_type: 'client_credentials',
//         client_id: CLIENT_ID,
//         client_secret: CLIENT_SECRET
//     })
// });


//     // console.log(`${icao24}`)
//     // console.log(`${CLIENT_ID}`)
//     // const header = new Headers();
//     // header.set('Authorization', 'Basic ' + btoa(CLIENT_ID + ":" + CLIENT_SECRET))

//     // const response = await fetch(flightStatUrl, { headers: header });

//     if (!tokenResponse.ok) {
//         console.log(`API Error: ${tokenResponse.status}`)
//         return json({ estArrivalAirport: null, estDepartureAirport: null});
//     }

//     const tokenData = await tokenResponse.json();
//     const accessToken = tokenData.access_token;

//     console.log('authentication is working')

//     const flightResponse = await fetch(flightStatUrl, {
//         headers: {
//             'Authorization': `Bearer ${accessToken}`
//         }
//     })
//     if (!flightResponse.ok) {
//         console.log('Flight api not working')
//         return json({ estArrivalAirport: null, estDepartureAirport: null});
//     }

//     const data = await flightResponse.json()
    
//     if (data && data.length > 0) {

//         data.sort((a, b) => b.firstSeen - a.firstSeen);
//         const currentFlight = data[0];
//         // return json(data[0]);

//         return json({
//         estArrivalAirport: currentFlight.estArrivalAirport || 'Unknown',
//         estDepartureAirport: currentFlight.estDepartureAirport || 'Unknown'
//      });
//     }
//     return json({
//         estArrivalAirport: null,
//         estDepartureAirport: null
//     });

    
// } catch (error) {
//     console.error('Error fetching flight stats:', error);
//     const mockRoute = getMockRoute(icao24)
//     return json(mockRoute);
// }
}