import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import { validateEnv } from '../config/env.js';
import { User } from '../models/User.js';
import { Shelter } from '../models/Shelter.js';
import { toGeoPoint } from '../utils/geo.js';

const DEMO_PASSWORD = process.env.SEED_DEMO_PASSWORD || 'Demo@12345';

const DEMO_USERS = [
  {
    name: 'LifeLink Demo Admin',
    email: 'admin@lifelink.demo',
    phone: '+919000000001',
    role: 'admin',
    organizationName: 'LifeLink Central Control (Demo)',
  },
  {
    name: 'Inspector Demo (Salt Lake)',
    email: 'police1@lifelink.demo',
    phone: '+919000000101',
    role: 'police',
    organizationName: 'Salt Lake Demo Police Station',
    lat: 22.5804,
    lng: 88.4179,
  },
  {
    name: 'Inspector Demo (Park Street)',
    email: 'police2@lifelink.demo',
    phone: '+919000000102',
    role: 'police',
    organizationName: 'Park Street Demo Police Station',
    lat: 22.5535,
    lng: 88.3526,
  },
  {
    name: 'Fire Officer Demo',
    email: 'fire1@lifelink.demo',
    phone: '+919000000151',
    role: 'fire_station',
    organizationName: 'Kolkata Central Fire Station (Demo)',
    lat: 22.5715,
    lng: 88.3688,
  },
  {
    name: 'EMT Demo Unit A-1',
    email: 'ambulance1@lifelink.demo',
    phone: '+919000000201',
    role: 'ambulance',
    organizationName: 'Kolkata Demo Ambulance A-1',
    lat: 22.5702,
    lng: 88.3991,
  },
  {
    name: 'Dr. Demo Desk',
    email: 'hospital1@lifelink.demo',
    phone: '+919000000301',
    role: 'hospital',
    organizationName: 'Demo General Hospital Kolkata',
    lat: 22.5675,
    lng: 88.3742,
  },
  {
    name: 'Blood Bank Coordinator',
    email: 'bloodbank1@lifelink.demo',
    phone: '+919000000401',
    role: 'blood_bank',
    organizationName: 'Demo Central Blood Bank',
    lat: 22.5621,
    lng: 88.3665,
    bloodStock: {
      'A+': 12,
      'A-': 4,
      'B+': 10,
      'B-': 3,
      'AB+': 6,
      'AB-': 2,
      'O+': 15,
      'O-': 5,
    },
  },
  {
    name: 'Demo Donor One (O-)',
    email: 'donor1@lifelink.demo',
    phone: '+919000000501',
    role: 'donor',
    lat: 22.5761,
    lng: 88.3712,
    donorDetails: {
      bloodGroup: 'O-',
      privacyConsent: true,
    },
  },
  {
    name: 'Demo Donor Two (A+)',
    email: 'donor2@lifelink.demo',
    phone: '+919000000502',
    role: 'donor',
    lat: 22.5699,
    lng: 88.4044,
    donorDetails: {
      bloodGroup: 'A+',
      privacyConsent: true,
    },
  },
  {
    name: 'Commander Demo Rescue',
    email: 'rescue1@lifelink.demo',
    phone: '+919000000601',
    role: 'rescue_team',
    organizationName: 'Demo Flood & Collapse Rescue Team',
    lat: 22.5855,
    lng: 88.4015,
  },
  {
    name: 'Demo Citizen',
    email: 'citizen@lifelink.demo',
    phone: '+919000000701',
    role: 'citizen',
  },
];

const DEMO_SHELTERS = [
  {
    name: 'Salt Lake Stadium Relief Camp (Demo)',
    address: 'Sector III, Bidhannagar, Kolkata 700098',
    type: 'flood',
    capacity: 500,
    occupancy: 180,
    isOpen: true,
    contactPhone: '+913300000001',
    lat: 22.569,
    lng: 88.4092,
  },
  {
    name: 'Sector V Community School Shelter (Demo)',
    address: 'EM Block, Sector V, Salt Lake, Kolkata 700091',
    type: 'cyclone',
    capacity: 250,
    occupancy: 210,
    isOpen: true,
    contactPhone: '+913300000002',
    lat: 22.5754,
    lng: 88.4312,
  },
  {
    name: 'Esplanade Medical Relief Tent (Demo)',
    address: 'Dharmatala Crossing, Kolkata 700013',
    type: 'medical',
    capacity: 120,
    occupancy: 45,
    isOpen: true,
    contactPhone: '+913300000003',
    lat: 22.5649,
    lng: 88.3519,
  },
  {
    name: 'Howrah Indoor Stadium Hall (Demo)',
    address: 'Kadamtala, Howrah 711101',
    type: 'general',
    capacity: 300,
    occupancy: 300,
    isOpen: true,
    contactPhone: '+913300000004',
    lat: 22.5892,
    lng: 88.3296,
  },
];

async function seedDemoData() {
  validateEnv();
  await connectDB();

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12);

  let usersCreated = 0;
  for (const item of DEMO_USERS) {
    const existing = await User.findOne({ email: item.email });
    if (existing) {
      continue;
    }

    const doc = {
      name: item.name,
      email: item.email,
      phone: item.phone,
      passwordHash,
      role: item.role,
      isVerified: true,
      emailVerified: true,
      phoneVerified: true,
      verificationStatus: 'approved',
      verificationNote: 'Seeded simulated demo account.',
      isSimulated: true,
      organizationName: item.organizationName || '',
      isAvailable: true,
    };

    if (typeof item.lat === 'number' && typeof item.lng === 'number') {
      doc.location = toGeoPoint(item.lat, item.lng);
      doc.lastLocationUpdatedAt = new Date();
    }
    if (item.donorDetails) doc.donorDetails = item.donorDetails;
    if (item.bloodStock) doc.bloodStock = item.bloodStock;

    await User.create(doc);
    usersCreated += 1;
  }

  let sheltersCreated = 0;
  for (const s of DEMO_SHELTERS) {
    const existing = await Shelter.findOne({ name: s.name });
    if (existing) continue;

    await Shelter.create({
      name: s.name,
      address: s.address,
      type: s.type,
      capacity: s.capacity,
      occupancy: s.occupancy,
      isOpen: s.isOpen,
      contactPhone: s.contactPhone,
      location: toGeoPoint(s.lat, s.lng),
    });
    sheltersCreated += 1;
  }

  console.log(`[SEED] Done! Created ${usersCreated} demo users and ${sheltersCreated} shelters.`);
  console.log(`[SEED] Demo login password for newly created accounts: ${DEMO_PASSWORD}`);
  await mongoose.disconnect();
}

seedDemoData().catch((err) => {
  console.error('[SEED] Failed:', err.message);
  process.exit(1);
});
