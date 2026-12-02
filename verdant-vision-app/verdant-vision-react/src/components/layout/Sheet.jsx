import React, { useRef, useLayoutEffect } from 'react';
import gsap from 'gsap';
import { useUI } from '../../context/UIContext';

import ProductDetail from '../product/ProductDetail';
import FilterSheet from '../filters/FilterSheet';
import LocationPicker from '../location/LocationPicker';
import Register from '../auth/Register';
import Login from '../auth/Login';
import TopUp from '../wallet/TopUp';
import DealConfirm from '../deal/DealConfirm';
import DealDetail from '../deal/DealDetail';
import AddProduce from '../seller/AddProduce';
import Notifications from '../misc/Notifications';
import HowItWorks from '../misc/HowItWorks';
import HelpFAQ from '../misc/HelpFAQ';
import WishlistSheet from '../misc/WishlistSheet';
import Support from '../misc/Support';

export default function Sheet() {
  const { sheet, closeSheet } = useUI();
  const overlayRef = useRef(null);

  useLayoutEffect(() => {
    if (!sheet || !overlayRef.current) return;

    const ctx = gsap.context(() => {
      const backdrop = overlayRef.current.querySelector('.sheet-backdrop');
      const panel = overlayRef.current.querySelector('.sheet');

      if (backdrop) {
        gsap.fromTo(
          backdrop,
          { opacity: 0 },
          { opacity: 1, duration: 0.24, ease: 'power2.out' }
        );
      }

      if (panel) {
        gsap.fromTo(
          panel,
          {
            y: 72,
            scaleY: 1.03,
            opacity: 0,
            transformOrigin: 'bottom center',
          },
          {
            y: 0,
            scaleY: 1,
            opacity: 1,
            duration: 0.48,
            ease: 'elastic.out(0.95, 0.76)',
            clearProps: 'transform,opacity',
          }
        );

        const bodyItems = panel.querySelectorAll('.sheet-body > *');
        if (bodyItems.length) {
          gsap.fromTo(
            bodyItems,
            { y: 10, opacity: 0 },
            {
              y: 0,
              opacity: 1,
              duration: 0.26,
              stagger: 0.03,
              delay: 0.08,
              ease: 'power2.out',
              clearProps: 'transform,opacity',
            }
          );
        }
      }
    }, overlayRef);

    return () => ctx.revert();
  }, [sheet?.type]);

  if (!sheet) return null;

  const renderContent = () => {
    switch (sheet.type) {
      case 'PRODUCT_DETAIL':
        return <ProductDetail {...sheet.props} />;
      case 'FILTER':
        return <FilterSheet {...sheet.props} />;
      case 'LOCATION':
        return <LocationPicker {...sheet.props} />;
      case 'REGISTER':
        return <Register {...sheet.props} />;
      case 'LOGIN':
        return <Login {...sheet.props} />;
      case 'TOP_UP':
        return <TopUp {...sheet.props} />;
      case 'DEAL_CONFIRM':
        return <DealConfirm {...sheet.props} />;
      case 'DEAL_DETAIL':
        return <DealDetail {...sheet.props} />;
      case 'ADD_PRODUCE':
        return <AddProduce {...sheet.props} />;
      case 'NOTIFICATIONS':
        return <Notifications {...sheet.props} />;
      case 'HOW_IT_WORKS':
        return <HowItWorks {...sheet.props} />;
      case 'HELP_FAQ':
        return <HelpFAQ {...sheet.props} />;
      case 'SUPPORT':
        return <Support {...sheet.props} />;
      case 'WISHLIST':
        return <WishlistSheet {...sheet.props} />;
      default:
        return null;
    }
  };

  return (
    <div className="sheet-overlay" ref={overlayRef} role="dialog" aria-modal="true">
      <div className="sheet-backdrop" onClick={closeSheet} />
      {renderContent()}
    </div>
  );
}
