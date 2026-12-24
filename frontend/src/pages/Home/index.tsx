import RestaurantInfo from "@/components/restaurant/RestaurantInfo";
import MenuCategories from "@/components/menu/MenuCategories";
import MenuSearch from "@/components/menu/MenuSearch";
import MenuList from "@/components/menu/MenuList";
import TranscriptPanel from "@/components/transcript/TranscriptPanel";
import CartPanel from "@/components/cart/CartPanel";

// On narrow screens the voice assistant and cart come before the long menu. On wide screens the
// menu scrolls with the page while the assistant and cart stay in view.
export default function Home() {
  return (
    <div className="mx-auto grid max-w-7xl grid-cols-1 gap-3 p-2 lg:grid-cols-12 lg:grid-rows-[auto_1fr]">
      <h1 className="sr-only">Order by voice or from the menu</h1>

      <section className="lg:col-span-4 lg:col-start-1 lg:row-start-1">
        <RestaurantInfo />
      </section>

      <section className="h-[26rem] lg:sticky lg:top-16 lg:col-span-5 lg:col-start-5 lg:row-span-2 lg:row-start-1 lg:h-[calc(100dvh-5rem)] lg:min-h-[28rem] lg:self-start">
        <TranscriptPanel />
      </section>

      <section className="lg:sticky lg:top-16 lg:col-span-3 lg:col-start-10 lg:row-span-2 lg:row-start-1 lg:max-h-[calc(100dvh-5rem)] lg:self-start lg:overflow-y-auto">
        <CartPanel />
      </section>

      <section className="space-y-3 rounded-lg border border-border bg-card p-4 lg:col-span-4 lg:col-start-1 lg:row-start-2 lg:self-start">
        <h2 className="font-semibold">Menu</h2>
        <MenuSearch />
        <MenuCategories />
        <MenuList />
      </section>
    </div>
  );
}
