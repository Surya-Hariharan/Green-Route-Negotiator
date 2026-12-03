export type PlaceCategory = 'metro' | 'college' | 'transit' | 'tech_park' | 'airport' | 'locality' | 'landmark';

export interface LocationPoint {
  lat: number;
  lon: number;
  label: string;
  title: string;
  subtitle: string;
  category: PlaceCategory;
}

type Row = [title: string, subtitle: string, label: string, lat: number, lon: number, category: PlaceCategory];

// prettier-ignore
const ROWS: Row[] = [
  ['Panimalar Engineering College', 'Bangalore Trunk Road, Poonamallee, Chennai', 'Panimalar Engineering College, Poonamallee', 13.0494, 80.0754, 'college'],
  ['IIT Madras (Indian Institute of Technology)', 'Sardar Patel Road, Adyar / Guindy, Chennai', 'IIT Madras, Adyar, Chennai', 12.9915, 80.2337, 'college'],
  ['Anna University (CEG Campus)', 'Sardar Patel Road, Guindy, Chennai', 'Anna University, Guindy, Chennai', 13.0109, 80.2354, 'college'],
  ['SSN College of Engineering', 'Old Mahabalipuram Road (OMR), Kalavakkam, Chennai', 'SSN College of Engineering, OMR, Chennai', 12.7509, 80.1973, 'college'],
  ['Rajalakshmi Engineering College (REC)', 'National Highway 4, Thandalam, Chennai', 'Rajalakshmi Engineering College, Thandalam', 13.0086, 80.0034, 'college'],
  ['Sri Venkateswara College of Engineering (SVCE)', 'Pennalur, Sriperumbudur, Tamil Nadu', 'SVCE, Sriperumbudur, Tamil Nadu', 12.9866, 79.9723, 'college'],
  ['SRM Institute of Science and Technology', 'GST Road, Kattankulathur, Chennai', 'SRM University, Kattankulathur, Chennai', 12.8230, 80.0451, 'college'],
  ['VIT Chennai Campus', 'Vandalur-Kelambakkam Road, Chennai', 'VIT Chennai, Vandalur-Kelambakkam Road', 12.8406, 80.1534, 'college'],
  ['Loyola College', 'Sterling Road, Nungambakkam, Chennai', 'Loyola College, Nungambakkam, Chennai', 13.0645, 80.2335, 'college'],
  ['PSG College of Technology', 'Avinashi Road, Peelamedu, Coimbatore', 'PSG College of Technology, Coimbatore', 11.0247, 77.0028, 'college'],
  ['Coimbatore Institute of Technology (CIT)', 'Civil Aerodrome Post, Peelamedu, Coimbatore', 'CIT, Peelamedu, Coimbatore', 11.0284, 77.0274, 'college'],
  ['Chennai Central Metro (Puratchi Thalaivar Dr. MGR)', 'Line 1 & 2 Inter-corridor Junction, Park Town, Chennai', 'Chennai Central Metro, Chennai', 13.0814, 80.2729, 'metro'],
  ['CMBT Metro Station (Puratchi Thalaivi Dr. J. Jayalalithaa)', 'Koyambedu Intermodal Hub, Chennai', 'CMBT Metro Station, Koyambedu, Chennai', 13.0686, 80.2039, 'metro'],
  ['Guindy Metro Station', 'Anna Salai, Race Course, Guindy, Chennai', 'Guindy Metro Station, Chennai', 13.0093, 80.2131, 'metro'],
  ['Chennai Airport Metro Station', 'Terminal Link, GST Road, Meenambakkam, Chennai', 'Chennai Airport Metro, Meenambakkam', 12.9808, 80.1642, 'metro'],
  ['Arignar Anna Alandur Metro', 'Interchange Station, GST Road, Alandur, Chennai', 'Alandur Metro Station, Chennai', 13.0042, 80.2015, 'metro'],
  ['Vadapalani Metro Station', '100 Feet Road, Vadapalani Junction, Chennai', 'Vadapalani Metro Station, Chennai', 13.0507, 80.2121, 'metro'],
  ['Anna Nagar Tower Metro', '2nd Avenue, Anna Nagar, Chennai', 'Anna Nagar Tower Metro, Chennai', 13.0862, 80.2120, 'metro'],
  ['Thirumangalam Metro Station', 'Jawaharlal Nehru Road, Thirumangalam, Chennai', 'Thirumangalam Metro, Chennai', 13.0853, 80.2016, 'metro'],
  ['Egmore Metro Station', 'Gandhi Irwin Road, Egmore Railway Station, Chennai', 'Egmore Metro Station, Chennai', 13.0791, 80.2611, 'metro'],
  ['Nandanam Metro Station', 'Anna Salai / Venkatanarayana Road Junction, Chennai', 'Nandanam Metro Station, Chennai', 13.0321, 80.2423, 'metro'],
  ['Puratchi Thalaivar Dr. M.G. Ramachandran Central (MAS)', 'EVR Periyar Salai, Park Town, Chennai', 'Chennai Central Railway Station, Chennai', 13.0821, 80.2756, 'transit'],
  ['Chennai Egmore Railway Station (MS)', 'Gandhi Irwin Road, Egmore, Chennai', 'Chennai Egmore Railway Station, Chennai', 13.0784, 80.2608, 'transit'],
  ['Kalaignar Centenary Bus Terminus (KCBT)', 'GST Road, Kilambakkam, Vandalur, Chennai', 'Kilambakkam Bus Terminus (KCBT), Chennai', 12.8726, 80.0821, 'transit'],
  ['Koyambedu CMBT Bus Stand', 'Inner Ring Road, Koyambedu, Chennai', 'Koyambedu CMBT Bus Stand, Chennai', 13.0687, 80.2051, 'transit'],
  ['Chennai International Airport (MAA)', 'GST Road, Meenambakkam, Chennai', 'Chennai International Airport (MAA)', 12.9941, 80.1709, 'airport'],
  ['Tambaram Railway & Bus Terminus', 'GST Road / Mudichur Road, Tambaram, Chennai', 'Tambaram Bus & Train Terminus, Chennai', 12.9249, 80.1200, 'transit'],
  ['Poonamallee Bus Terminus', 'Trunk Road, Poonamallee, Chennai', 'Poonamallee Bus Terminus, Chennai', 13.0517, 80.0948, 'transit'],
  ['Velachery MRTS & Bus Hub', 'Inner Ring Road, Velachery, Chennai', 'Velachery MRTS & Transit Hub, Chennai', 12.9759, 80.2212, 'transit'],
  ['Gandhipuram Central Bus Stand', 'Dr Nanjappa Road, Gandhipuram, Coimbatore', 'Gandhipuram Bus Stand, Coimbatore', 11.0168, 76.9686, 'transit'],
  ['Tidel Park Chennai', 'Old Mahabalipuram Road (OMR), Tharamani, Chennai', 'Tidel Park, Tharamani, Chennai', 12.9897, 80.2483, 'tech_park'],
  ['DLF Cybercity', 'Mount Poonamallee Road, Manapakkam / Porur, Chennai', 'DLF Cybercity, Porur, Chennai', 13.0232, 80.1654, 'tech_park'],
  ['SIPCOT IT Park Siruseri', 'OMR Corridor, Siruseri, Chennai', 'SIPCOT IT Park, Siruseri, Chennai', 12.8282, 80.2195, 'tech_park'],
  ['Olympia Tech Park', 'SIDCO Industrial Estate, Guindy, Chennai', 'Olympia Tech Park, Guindy, Chennai', 13.0118, 80.2078, 'tech_park'],
  ['Ascendas International Tech Park', 'CSIR Road, Taramani, Chennai', 'Ascendas Tech Park, Taramani, Chennai', 12.9863, 80.2435, 'tech_park'],
  ['TIDEL Park Coimbatore', 'ELCOT SEZ, Civil Aerodrome Post, Coimbatore', 'TIDEL Park Coimbatore', 11.0287, 77.0371, 'tech_park'],
  ['Velachery', 'South Chennai residential & commercial hub', 'Velachery, Chennai', 12.9759, 80.2212, 'locality'],
  ['T. Nagar (Thyagaraya Nagar)', 'Panagal Park, Usman Road Shopping District, Chennai', 'T. Nagar, Chennai', 13.0418, 80.2341, 'locality'],
  ['Anna Nagar West / Roundtana', 'Shanti Colony, 2nd Avenue, Chennai', 'Anna Nagar, Chennai', 13.0850, 80.2101, 'locality'],
  ['Adyar', 'L.B. Road, Adyar Bridge, South Chennai', 'Adyar, Chennai', 13.0012, 80.2565, 'locality'],
  ['Nungambakkam', 'Khader Nawaz Khan Road, College Road, Chennai', 'Nungambakkam, Chennai', 13.0569, 80.2425, 'locality'],
  ['Mylapore', 'Kapaleeshwarar Temple, Luz Church Road, Chennai', 'Mylapore, Chennai', 13.0368, 80.2676, 'locality'],
  ['Besant Nagar (Elliot\'s Beach)', 'Beach Road, 6th Avenue, Chennai', 'Besant Nagar, Chennai', 13.0001, 80.2667, 'landmark'],
  ['Marina Beach', 'Kamarajar Promenade, Triplicane, Chennai', 'Marina Beach, Chennai', 13.0500, 80.2824, 'landmark'],
  ['Porur Junction', 'Mount Poonamallee Road, Chennai', 'Porur, Chennai', 13.0382, 80.1565, 'locality'],
  ['Sholinganallur Junction', 'OMR - ECR Link Road Junction, Chennai', 'Sholinganallur, OMR, Chennai', 12.9010, 80.2279, 'locality'],
  ['R.S. Puram', 'DB Road, Coimbatore West', 'R.S. Puram, Coimbatore', 11.0089, 76.9509, 'locality'],
  ['Peelamedu', 'Avinashi Road, Coimbatore East', 'Peelamedu, Coimbatore', 11.0270, 77.0125, 'locality'],
];

/** Instant suggestions; anything else is looked up online. */
export const PLACES: LocationPoint[] = ROWS.map(([title, subtitle, label, lat, lon, category]) => ({
  title, subtitle, label, lat, lon, category,
}));

const point = (label: string, lat: number, lon: number): LocationPoint => ({
  label, lat, lon, title: label, subtitle: 'Coimbatore', category: 'locality',
});

/** The fixed demo trip; its coordinates match the backend's cached fallback route. */
export const DEMO_TRIP = {
  origin: point('Tidel Park, Coimbatore', 10.9955, 76.9605),
  destination: point('PSG Tech, Coimbatore', 11.007, 76.9735),
  approxDistanceKm: 3.2,
};
