/* ── Mobile: floating animated dock ─────────────────────────────── */

const isActive = (pathname: string, to: string) => (to === "/" ? pathname === "/" : pathname === to || pathname.startsWith(to + "/"));

function MobileDock({ pathname }: { pathname: string }) {
  return (
    <motion.nav
      initial={{ y: 100, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ type: "spring", stiffness: 260, damping: 26, delay: 0.05 }}
      className="fixed inset-x-0 bottom-0 z-50 px-3 md:hidden"
      style={{ paddingBottom: "max(env(safe-area-inset-bottom), 10px)" }}
      aria-label="Main navigation"
    >
      <div
        className="relative mx-auto grid h-[66px] max-w-md grid-cols-5 rounded-[26px] border border-slate-200/70 bg-white/95 px-1.5"
        style={{ backdropFilter: "blur(18px)", boxShadow: "0 10px 30px -8px rgba(15,23,42,0.25), 0 2px 6px rgba(15,23,42,0.06)" }}
      >
        {items.map(({ to, label, icon: Icon, ...rest }) => {
          const active = isActive(pathname, to);
          if ((rest as { special?: boolean }).special) return <CenterButton key={to} to={to} label={label} active={active} />;
          return (
            <Link key={to} to={to} aria-label={label} className="relative flex flex-col items-center justify-center">
              <motion.div whileTap={{ scale: 0.88 }} className="flex flex-col items-center gap-1">
                <span className="relative grid h-8 w-12 place-items-center">
                  {active && (
                    <motion.span
                      layoutId="dock-pill"
                      className="absolute inset-0 rounded-full"
                      style={{ background: "#FFF1E0" }}
                      transition={{ type: "spring", stiffness: 450, damping: 34 }}
                    />
                  )}
                  <motion.span
                    animate={active ? { y: [0, -3, 0] } : { y: 0 }}
                    transition={{ duration: 0.35, ease: "easeOut" }}
                    className="relative"
                  >
                    <Icon
                      className="h-[21px] w-[21px] transition-colors duration-200"
                      strokeWidth={active ? 2.4 : 2}
                      style={{ color: active ? ORANGE : "#94A3B8" }}
                    />
                  </motion.span>
                </span>
                <span
                  className="text-[10px] font-bold leading-none transition-colors duration-200"
                  style={{ color: active ? ORANGE : "#94A3B8" }}
                >
                  {label}
                </span>
              </motion.div>
            </Link>
          );
        })}
      </div>
    </motion.nav>
  );
}

function CenterButton({ to, label, active }: { to: string; label: string; active: boolean }) {
  return (
    <Link to={to} aria-label={label} className="relative flex flex-col items-center justify-end pb-[9px]">
      <motion.span
        whileTap={{ scale: 0.9 }}
        whileHover={{ y: -2 }}
        className="absolute -top-6 grid h-[58px] w-[58px] place-items-center rounded-full border-[4px] border-white"
        style={{
          background: `linear-gradient(145deg, #FFA53D, ${ORANGE} 50%, #F26B00)`,
          boxShadow: `0 8px 18px -4px ${ORANGE}99`,
        }}
      >
        <motion.span
          animate={{ rotate: [0, 14, -10, 0], scale: [1, 1.1, 1] }}
          transition={{ duration: 1.6, repeat: Infinity, repeatDelay: 2.5, ease: "easeInOut" }}
          className="grid place-items-center"
        >
          <Sparkles className="h-6 w-6 text-white" strokeWidth={2.2} />
        </motion.span>
      </motion.span>
      <span className="text-[10px] font-bold leading-none" style={{ color: active ? ORANGE : "#94A3B8" }}>
        {label}
      </span>
    </Link>
  );
}
