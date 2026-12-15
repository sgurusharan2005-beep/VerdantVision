import React, { useRef, useLayoutEffect, lazy, Suspense } from 'react';
import gsap from 'gsap';
import { useUI } from '../../context/UIContext';

const ProductDetail = lazy(() => import('../product/ProductDetail'));
const FilterSheet = lazy(() => import('../filters/FilterSheet'));
const LocationPicker = lazy(() => import('../location/LocationPicker'));
const Register = lazy(() => import('../auth/Register'));
const Login = lazy(() => import('../auth/Login'));
const TopUp = lazy(() => import('../wallet/TopUp'));
const DealConfirm = lazy(() => import('../deal/DealConfirm'));
const DealDetail = lazy(() => import('../deal/DealDetail'));
const AddProduce = lazy(() => import('../seller/AddProduce'));
const Notifications = lazy(() => import('../misc/Notifications'));
const HowItWorks = lazy(() => import('../misc/HowItWorks'));
const HelpFAQ = lazy(() => import('../misc/HelpFAQ'));
const WishlistSheet = lazy(() => import('../misc/WishlistSheet'));
const Support = lazy(() => import('../misc/Support'));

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
      <Suspense fallback={<div className="sheet"><div className="sheet-grip" /><div className="sheet-body" style={{ padding: '32px 16px', textAlign: 'center', color: 'var(--muted)' }}>Loading…</div></div>}>
        {renderContent()}
      </Suspense>
    </div>
  );
}
