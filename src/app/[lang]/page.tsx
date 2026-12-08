import { Header } from "@/components/Header";
import { Hero } from "@/components/Hero";
import { ListsArchitecture } from "@/components/ListsArchitecture";
import { RankingTable } from "@/components/RankingTable";
import { Mission } from "@/components/Mission";
import { MethodologyStrip } from "@/components/MethodologyStrip";
import { Stats } from "@/components/Stats";
import { Insights } from "@/components/Insights";
import { NominationCTA } from "@/components/NominationCTA";
import { Footer } from "@/components/Footer";
import { allInsightCards } from "@/lib/publishedInsights";

export default function Home() {
  return (
    <div className="flex flex-1 flex-col">
      <Header />
      <main className="flex-1">
        <Hero />
        <ListsArchitecture />
        <RankingTable />
        <Mission />
        <MethodologyStrip />
        <Stats />
        <Insights items={allInsightCards()} limit={6} />
        <NominationCTA />
      </main>
      <Footer />
    </div>
  );
}
