const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const axios = require('axios');
const { v4: uuidv4 } = require('uuid');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// Service types are a catalog only. Each cleaner sets their own price per type.
const SERVICE_TYPES = [
  { id: 'party', name: 'Post-Party Cleanup', description: 'After a house party or event. Kitchen, living room, and the mess left behind.' },
  { id: 'apartment', name: 'Apartment Deep Clean', description: 'A full clean for a student apartment or house.' },
  { id: 'move-out', name: 'Move-Out Clean', description: 'End-of-lease clean aimed at getting the deposit back.' },
  { id: 'tailgate', name: 'Tailgate Site Cleanup', description: 'Stadium parking or outdoor event cleanup.' }
];

const serviceName = (typeId) => SERVICE_TYPES.find(s => s.id === typeId)?.name || typeId;
const PRICE_MIN = 40;
const PRICE_MAX = 300;

function parseServices(services) {
  if (!Array.isArray(services) || services.length === 0) {
    return { error: 'Offer at least one service with a price' };
  }
  const next = [];
  const seen = new Set();
  for (const item of services) {
    if (!item || !SERVICE_TYPES.some(s => s.id === item.type)) {
      return { error: 'Each service needs a known type' };
    }
    if (seen.has(item.type)) {
      return { error: 'List each service type once' };
    }
    const price = Number(item.price);
    if (!Number.isFinite(price) || price < PRICE_MIN || price > PRICE_MAX) {
      return { error: `Each price must be between $${PRICE_MIN} and $${PRICE_MAX}` };
    }
    seen.add(item.type);
    next.push({ type: item.type, price: Math.round(price) });
  }
  return { services: next };
}

// In-memory data stores (replace with DB for production).
// Prices live on the cleaner, the way a host sets a nightly rate.
let cleaners = [
  {
    id: 'c1',
    name: 'Alex Chen',
    rating: 4.8,
    reviewCount: 36,
    neighborhood: 'Central Campus',
    bio: 'Junior who cleans the same night as the party. I focus on kitchens, bathrooms, and sticky floors so the house is usable again by morning.',
    available: true,
    services: [
      { type: 'party', price: 75 },
      { type: 'apartment', price: 120 }
    ]
  },
  {
    id: 'c2',
    name: 'Jordan Smith',
    rating: 4.9,
    reviewCount: 51,
    neighborhood: 'Kerrytown',
    bio: 'Detail-oriented and used to lease walkthroughs. I bring my own supplies and photograph the finished rooms.',
    available: true,
    services: [
      { type: 'apartment', price: 160 },
      { type: 'move-out', price: 210 }
    ]
  },
  {
    id: 'c3',
    name: 'Taylor Rivera',
    rating: 4.7,
    reviewCount: 28,
    neighborhood: 'South University',
    bio: 'Game-day regular. I clear tailgate lots and post-party houses within a few blocks of the stadium.',
    available: true,
    services: [
      { type: 'party', price: 110 },
      { type: 'tailgate', price: 70 }
    ]
  },
  {
    id: 'c4',
    name: 'Priya Patel',
    rating: 4.6,
    reviewCount: 19,
    neighborhood: 'North Campus',
    bio: 'Engineering student with weekend availability. Good fit for apartments that need a reset, not a construction-level clean.',
    available: true,
    services: [
      { type: 'apartment', price: 95 },
      { type: 'move-out', price: 150 }
    ]
  },
  {
    id: 'c5',
    name: 'Sam Okonkwo',
    rating: 4.5,
    reviewCount: 22,
    neighborhood: 'Burns Park',
    bio: 'Budget-friendly option for houses that just need the obvious mess gone. I work fast and stick to the rooms you list.',
    available: true,
    services: [
      { type: 'party', price: 60 },
      { type: 'tailgate', price: 55 },
      { type: 'apartment', price: 140 }
    ]
  },
  {
    id: 'c6',
    name: 'Morgan Lee',
    rating: 5.0,
    reviewCount: 17,
    neighborhood: 'Downtown Ann Arbor',
    bio: 'I treat move-outs like a checklist: appliances, baseboards, inside cabinets. Higher rate because the walkthrough is included.',
    available: true,
    services: [
      { type: 'move-out', price: 240 },
      { type: 'apartment', price: 180 }
    ]
  },
  {
    id: 'c7',
    name: 'Riley Brooks',
    rating: 4.4,
    reviewCount: 14,
    neighborhood: 'State Street',
    bio: 'Available on short notice for parties and tailgates. Text me the address and I can usually be there the same day.',
    available: true,
    services: [
      { type: 'party', price: 90 },
      { type: 'tailgate', price: 80 }
    ]
  },
  {
    id: 'c8',
    name: 'Casey Nguyen',
    rating: 4.9,
    reviewCount: 33,
    neighborhood: 'Packard',
    bio: 'Houses along Packard and nearby. I offer party, apartment, and move-out cleans, each at the rate listed on my profile.',
    available: true,
    services: [
      { type: 'apartment', price: 110 },
      { type: 'party', price: 85 },
      { type: 'move-out', price: 170 }
    ]
  }
];

let appointments = [];
let jobs = [];

const GROK_BOT_WEBHOOK = process.env.GROK_BOT_WEBHOOK || 'https://your-grok-bot-webhook.example.com/trigger';

app.use(cors());
app.use(bodyParser.json());
app.use(express.static(path.join(__dirname, 'public')));

function withServiceNames(cleaner) {
  return {
    ...cleaner,
    services: cleaner.services.map(s => ({
      type: s.type,
      price: s.price,
      name: serviceName(s.type)
    }))
  };
}

function parseOptionalNumber(value) {
  if (value === undefined || value === null || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function matchingServices(cleaner, { serviceType, minPrice, maxPrice }) {
  const relevant = serviceType
    ? cleaner.services.filter(s => s.type === serviceType)
    : cleaner.services;
  return relevant.filter(s => {
    if (minPrice !== null && s.price < minPrice) return false;
    if (maxPrice !== null && s.price > maxPrice) return false;
    return true;
  });
}

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: 'UMich CleanConnect API running' });
});

app.get('/api/services', (req, res) => {
  res.json({ services: SERVICE_TYPES });
});

// Marketplace search. Prices come from each cleaner's profile.
app.get('/api/cleaners', (req, res) => {
  const serviceType = req.query.serviceType || '';
  const minPrice = parseOptionalNumber(req.query.minPrice);
  const maxPrice = parseOptionalNumber(req.query.maxPrice);
  const sort = req.query.sort || 'rating';
  const includeUnavailable = req.query.all === '1';

  if (serviceType && !SERVICE_TYPES.some(s => s.id === serviceType)) {
    return res.status(400).json({ error: 'Unknown service type' });
  }

  const filters = { serviceType, minPrice, maxPrice };
  let results = cleaners.filter(c => includeUnavailable || c.available);
  results = results.filter(c => matchingServices(c, filters).length > 0);

  results = results.map(c => {
    const matched = matchingServices(c, filters);
    const shown = Math.min(...matched.map(s => s.price));
    return {
      ...withServiceNames(c),
      displayPrice: shown,
      priceLabel: serviceType ? serviceName(serviceType) : 'From'
    };
  });

  results.sort((a, b) => {
    if (sort === 'price-asc') return a.displayPrice - b.displayPrice;
    if (sort === 'price-desc') return b.displayPrice - a.displayPrice;
    const score = (cleaner) => (typeof cleaner.rating === 'number' ? cleaner.rating : -1);
    return score(b) - score(a);
  });

  res.json({
    services: SERVICE_TYPES,
    count: results.length,
    cleaners: results
  });
});

app.get('/api/cleaners/:id', (req, res) => {
  const cleaner = cleaners.find(c => c.id === req.params.id);
  if (!cleaner) return res.status(404).json({ error: 'Cleaner not found' });
  res.json({
    cleaner: withServiceNames(cleaner),
    services: SERVICE_TYPES
  });
});

function applyProfileFields(cleaner, body) {
  const { name, email, bio, neighborhood, available } = body;
  if (typeof name === 'string' && name.trim()) cleaner.name = name.trim();
  if (typeof email === 'string') cleaner.email = email.trim();
  if (typeof bio === 'string') cleaner.bio = bio.trim();
  if (typeof neighborhood === 'string' && neighborhood.trim()) cleaner.neighborhood = neighborhood.trim();
  if (typeof available === 'boolean') cleaner.available = available;
}

// Someone new publishes a listing. Prices are the ones they set per service.
app.post('/api/cleaners', (req, res) => {
  const { name, email, bio, neighborhood, available, services } = req.body;
  if (!name || !String(name).trim()) {
    return res.status(400).json({ error: 'Add your name' });
  }
  if (!neighborhood || !String(neighborhood).trim()) {
    return res.status(400).json({ error: 'Add the area where you work' });
  }
  if (!bio || !String(bio).trim()) {
    return res.status(400).json({ error: 'Add a short description for your profile' });
  }
  const parsed = parseServices(services);
  if (parsed.error) return res.status(400).json({ error: parsed.error });

  const cleaner = {
    id: uuidv4(),
    name: String(name).trim(),
    email: email ? String(email).trim() : '',
    rating: null,
    reviewCount: 0,
    neighborhood: String(neighborhood).trim(),
    bio: String(bio).trim(),
    available: available !== false,
    services: parsed.services
  };
  cleaners.push(cleaner);
  res.status(201).json({ success: true, cleaner: withServiceNames(cleaner) });
});

// Cleaner edits their profile and the price for each service they offer.
app.put('/api/cleaners/:id', (req, res) => {
  const cleaner = cleaners.find(c => c.id === req.params.id);
  if (!cleaner) return res.status(404).json({ error: 'Cleaner not found' });

  applyProfileFields(cleaner, req.body);

  if (req.body.services !== undefined) {
    const parsed = parseServices(req.body.services);
    if (parsed.error) return res.status(400).json({ error: parsed.error });
    cleaner.services = parsed.services;
  }

  res.json({ success: true, cleaner: withServiceNames(cleaner) });
});

app.post('/api/appointments', async (req, res) => {
  const { customerName, email, location, serviceType, preferredDate, preferredTime, notes, cleanerId } = req.body;

  if (!customerName || !location || !serviceType || !preferredDate || !cleanerId) {
    return res.status(400).json({
      error: 'Missing required fields: customerName, location, serviceType, preferredDate, cleanerId'
    });
  }

  if (!SERVICE_TYPES.some(s => s.id === serviceType)) {
    return res.status(400).json({ error: 'Unknown service type' });
  }

  const cleaner = cleaners.find(c => c.id === cleanerId);
  if (!cleaner || !cleaner.available) {
    return res.status(400).json({ error: 'That cleaner is not available' });
  }

  const offering = cleaner.services.find(s => s.type === serviceType);
  if (!offering) {
    return res.status(400).json({ error: 'This cleaner does not offer that service. Check the prices on their profile.' });
  }

  const appointment = {
    id: uuidv4(),
    customerName,
    email: email || 'customer@umich.edu',
    location,
    serviceType,
    serviceName: serviceName(serviceType),
    preferredDate,
    preferredTime: preferredTime || 'Morning',
    notes: notes || '',
    cleanerId: cleaner.id,
    cleanerName: cleaner.name,
    quotedPrice: offering.price,
    status: 'requested',
    createdAt: new Date().toISOString()
  };

  appointments.push(appointment);

  const job = {
    id: uuidv4(),
    appointmentId: appointment.id,
    serviceType,
    serviceName: serviceName(serviceType),
    location,
    preferredDate,
    preferredTime: preferredTime || 'Morning',
    notes: notes || '',
    quotedPrice: offering.price,
    status: 'requested',
    assignedCleanerId: cleaner.id,
    assignedCleanerName: cleaner.name,
    createdAt: new Date().toISOString()
  };
  jobs.push(job);

  try {
    await axios.post(GROK_BOT_WEBHOOK, {
      event: 'new_booking_request',
      appointment,
      job,
      timestamp: new Date().toISOString()
    });
    console.log('Webhook sent to Grok Bot for new booking:', appointment.id);
  } catch (err) {
    console.error('Failed to send webhook to Grok Bot:', err.message);
  }

  res.status(201).json({ success: true, appointment, jobId: job.id });
});

app.get('/api/appointments/:id', (req, res) => {
  const appt = appointments.find(a => a.id === req.params.id);
  if (!appt) return res.status(404).json({ error: 'Appointment not found' });
  const relatedJob = jobs.find(j => j.appointmentId === appt.id);
  res.json({ appointment: appt, job: relatedJob });
});

app.get('/api/jobs/open', (req, res) => {
  const openJobs = jobs.filter(j => j.status === 'open').map(job => {
    const appt = appointments.find(a => a.id === job.appointmentId);
    return { ...job, customerName: appt?.customerName };
  });
  res.json({ jobs: openJobs });
});

// Requests sent to a specific cleaner from their marketplace profile.
app.get('/api/jobs/for/:cleanerId', (req, res) => {
  const mine = jobs.filter(j => j.assignedCleanerId === req.params.cleanerId).map(job => {
    const appt = appointments.find(a => a.id === job.appointmentId);
    return { ...job, customerName: appt?.customerName, email: appt?.email };
  });
  res.json({ jobs: mine });
});

app.post('/api/jobs/:id/accept', async (req, res) => {
  const { cleanerId, cleanerName } = req.body;
  const job = jobs.find(j => j.id === req.params.id);

  if (!job) return res.status(404).json({ error: 'Job not found' });
  if (job.status !== 'open' && job.status !== 'requested') {
    return res.status(400).json({ error: 'Job is no longer available' });
  }

  const cleaner = cleaners.find(c => c.id === cleanerId);
  if (!cleaner) return res.status(400).json({ error: 'Invalid cleaner' });

  if (job.status === 'requested' && job.assignedCleanerId && job.assignedCleanerId !== cleanerId) {
    return res.status(400).json({ error: 'This request was sent to a different cleaner' });
  }

  job.status = 'assigned';
  job.assignedCleanerId = cleanerId;
  job.assignedCleanerName = cleanerName || cleaner.name;
  job.acceptedAt = new Date().toISOString();

  const appt = appointments.find(a => a.id === job.appointmentId);
  if (appt) {
    appt.status = 'confirmed';
    appt.assignedCleaner = job.assignedCleanerName;
  }

  try {
    await axios.post(GROK_BOT_WEBHOOK, {
      event: 'job_accepted',
      job,
      appointment: appt,
      cleaner,
      timestamp: new Date().toISOString()
    });
    console.log('Webhook sent to Grok Bot for job accepted:', job.id);
  } catch (err) {
    console.error('Failed to send webhook to Grok Bot:', err.message);
  }

  res.json({ success: true, job, appointment: appt });
});

app.post('/api/jobs/:id/status', (req, res) => {
  const { status } = req.body;
  const job = jobs.find(j => j.id === req.params.id);
  if (!job) return res.status(404).json({ error: 'Job not found' });

  const validStatuses = ['open', 'requested', 'assigned', 'in-progress', 'completed', 'cancelled'];
  if (!validStatuses.includes(status)) return res.status(400).json({ error: 'Invalid status' });

  job.status = status;
  if (status === 'completed') job.completedAt = new Date().toISOString();

  const appt = appointments.find(a => a.id === job.appointmentId);
  if (appt) appt.status = status === 'assigned' ? 'confirmed' : status;

  res.json({ success: true, job });
});

app.post('/api/bot/assign-cleaner', (req, res) => {
  const { jobId, cleanerId } = req.body;
  const job = jobs.find(j => j.id === jobId);
  if (!job) return res.status(404).json({ error: 'Job not found' });

  const cleaner = cleaners.find(c => c.id === cleanerId);
  if (!cleaner) return res.status(400).json({ error: 'Cleaner not found' });

  job.status = 'assigned';
  job.assignedCleanerId = cleanerId;
  job.assignedCleanerName = cleaner.name;

  const appt = appointments.find(a => a.id === job.appointmentId);
  if (appt) {
    appt.status = 'confirmed';
    appt.assignedCleaner = cleaner.name;
    appt.cleanerId = cleaner.id;
    appt.cleanerName = cleaner.name;
  }

  res.json({ success: true, job, message: 'Cleaner assigned by Grok Bot' });
});

app.get('/api/debug', (req, res) => {
  res.json({ appointments, jobs, cleaners, services: SERVICE_TYPES });
});

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'customer.html'));
});

app.get('/cleaner', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'cleaner.html'));
});

app.listen(PORT, () => {
  console.log(`UMich CleanConnect server running on http://localhost:${PORT}`);
  console.log(`Customer app: http://localhost:${PORT}/`);
  console.log(`Cleaner app: http://localhost:${PORT}/cleaner`);
  console.log(`Set GROK_BOT_WEBHOOK env var for Grok Bot integration`);
});
