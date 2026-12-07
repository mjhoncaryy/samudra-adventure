import { LoadingNotice } from '@/components/ui/Notice';

export default function RootLoading() {
  return (
    <main id="main" className="wrap flex-1 py-16">
      <LoadingNotice message="Memuat halaman Samudra Adventure..." />
    </main>
  );
}
