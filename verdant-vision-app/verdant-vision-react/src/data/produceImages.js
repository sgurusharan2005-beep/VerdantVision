// Real Photorealistic Commercial Produce PNG Images
import catAll from '../assets/images/cat-all.png';
import catVeg from '../assets/images/cat-veg.png';
import catKeerai from '../assets/images/cat-keerai.png';
import catFruits from '../assets/images/cat-fruits.png';
import catHerbs from '../assets/images/cat-herbs.png';
import catMicrogreens from '../assets/images/cat-microgreens.png';

import prodTomato from '../assets/images/prod-tomato.png';
import prodBrinjal from '../assets/images/prod-brinjal.png';
import prodPotato from '../assets/images/prod-potato.png';
import prodChilli from '../assets/images/prod-chilli.png';
import prodKeerai from '../assets/images/prod-keerai.png';
import prodMint from '../assets/images/prod-mint.png';
import prodCurryLeaves from '../assets/images/prod-curry-leaves.png';
import prodCucumber from '../assets/images/prod-cucumber.png';
import prodMicrogreens from '../assets/images/prod-microgreens.png';
import prodLettuce from '../assets/images/prod-lettuce.png';
import prodBanana from '../assets/images/prod-banana.png';
import prodPapaya from '../assets/images/prod-papaya.png';
import prodCoriander from '../assets/images/prod-coriander.png';
import prodLemon from '../assets/images/prod-lemon.png';
import prodSpinach from '../assets/images/prod-spinach.png';
import prodGuava from '../assets/images/prod-guava.png';

export const CATEGORY_IMAGES = {
  all: catAll,
  vegetables: catVeg,
  keerai: catKeerai,
  'leafy greens': catKeerai,
  greens: catKeerai,
  fruits: catFruits,
  herbs: catHerbs,
  microgreens: catMicrogreens,
};

export function getCategoryPhoto(catKey) {
  const k = String(catKey || '').toLowerCase().trim();
  return CATEGORY_IMAGES[k] || catAll;
}

/* For crops with no picture of their own. Another crop's photo would mislabel the listing. */
export const PLACEHOLDER_PHOTO = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><rect width="96" height="96" rx="16" fill="#F1F5F9"/><g fill="none" stroke="#64748B" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M48 70V44"/><path d="M48 50c-2-12-11-18-22-17 0 12 9 19 22 17z"/><path d="M48 44c1-11 9-18 22-17 0 12-9 19-22 17z"/><path d="M32 72h32"/></g></svg>')}`;

export function getProducePhoto(name = '') {
  const n = String(name || '').toLowerCase();

  if (n.includes('tomato') || n.includes('thakkali')) return prodTomato;
  if (n.includes('brinjal') || n.includes('eggplant') || n.includes('kathiri')) return prodBrinjal;
  if (n.includes('potato') || n.includes('urulai')) return prodPotato;
  if (n.includes('chilli') || n.includes('milagai')) return prodChilli;
  if (n.includes('curry leaf') || n.includes('curry leaves') || n.includes('karuveppilai')) return prodCurryLeaves;
  if (n.includes('spinach') || n.includes('palak')) return prodSpinach;
  if (n.includes('keerai') || n.includes('amaranth')) return prodKeerai;
  if (n.includes('mint') || n.includes('pudina')) return prodMint;
  if (n.includes('cucumber') || n.includes('vellarikkai')) return prodCucumber;
  if (n.includes('microgreen')) return prodMicrogreens;
  if (n.includes('lettuce') || n.includes('salad')) return prodLettuce;
  if (n.includes('banana') || n.includes('valai')) return prodBanana;
  if (n.includes('papaya') || n.includes('pappali')) return prodPapaya;
  if (n.includes('coriander') || n.includes('cilantro') || n.includes('kothumalli')) return prodCoriander;
  if (n.includes('lemon') || n.includes('elumichai')) return prodLemon;
  if (n.includes('guava') || n.includes('koyya')) return prodGuava;

  return PLACEHOLDER_PHOTO;
}
