/**
 * Remonté à chaque navigation (contrairement au layout) : chaque page entre
 * avec un léger fondu et un glissement vers le haut.
 *
 * Animation en CSS (classe `page-enter`) plutôt qu'en JavaScript : la page est
 * lisible même sans JavaScript, et « réduire les animations » la désactive.
 */
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="page-enter flex flex-1 flex-col">{children}</div>;
}
