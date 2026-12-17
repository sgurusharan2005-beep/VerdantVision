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

export function getProducePhoto(name = '', category = '') {
  const n = String(name || '').toLowerCase();

  if (n.includes('tomato') || n.includes('thakkali')) return prodTomato;
  if (n.includes('brinjal') || n.includes('eggplant') || n.includes('kathiri')) return prodBrinjal;
  if (n.includes('potato') || n.includes('urulai')) return prodPotato;
  if (n.includes('chilli') || n.includes('pepper') || n.includes('milagai')) return prodChilli;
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

  // Category fallback
  const c = String(category || '').toLowerCase();
  if (c.includes('keerai') || c.includes('green')) return prodKeerai;
  if (c.includes('fruit')) return prodBanana;
  if (c.includes('herb')) return prodMint;
  if (c.includes('micro')) return prodMicrogreens;
  if (c.includes('veg')) return prodTomato;

  return prodTomato;
}
