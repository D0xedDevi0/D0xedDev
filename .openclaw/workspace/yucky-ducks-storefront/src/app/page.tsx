import Image from 'next/image';
import { getProducts } from '@/lib/shopify';

export default async function Home() {
  const products = await getProducts();

  return (
    <main className="min-h-screen bg-neutral-900 text-white p-8">
      <header className="max-w-7xl mx-auto mb-12 text-center">
        <h1 className="text-5xl font-bold mb-4 tracking-tight">Yucky Ducks Store</h1>
        <p className="text-neutral-400 text-lg">Official Merchandise & Gear</p>
      </header>

      <section className="max-w-7xl mx-auto">
        {products.length === 0 ? (
          <div className="text-center text-neutral-500 py-20">
            <p>No products found or still syncing.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-8">
            {products.map(({ node }: any) => {
              const image = node.images.edges[0]?.node;
              const price = node.priceRange.minVariantPrice;

              return (
                <div 
                  key={node.id} 
                  className="bg-neutral-800 rounded-xl overflow-hidden hover:ring-2 hover:ring-blue-500 transition-all duration-200 group"
                >
                  <div className="aspect-square relative bg-neutral-700 overflow-hidden">
                    {image ? (
                      <img 
                        src={image.url} 
                        alt={image.altText || node.title} 
                        className="object-cover w-full h-full group-hover:scale-105 transition-transform duration-500"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-neutral-500">
                        No Image
                      </div>
                    )}
                  </div>
                  
                  <div className="p-5">
                    <h2 className="font-semibold text-lg mb-2 truncate">{node.title}</h2>
                    <p className="text-blue-400 font-medium">
                      ${parseFloat(price.amount).toFixed(2)} {price.currencyCode}
                    </p>
                    <button className="mt-4 w-full bg-blue-600 hover:bg-blue-500 text-white font-medium py-2 px-4 rounded-lg transition-colors">
                      View Details
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}
