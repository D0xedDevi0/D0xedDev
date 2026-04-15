export async function storefrontFetch({ query, variables }: { query: string; variables?: any }) {
  const endpoint = `https://${process.env.NEXT_PUBLIC_SHOPIFY_STORE_DOMAIN}/api/2024-01/graphql.json`;
  const key = process.env.NEXT_PUBLIC_SHOPIFY_STOREFRONT_ACCESS_TOKEN;

  if (!key) {
    throw new Error('Shopify Storefront API token is missing');
  }

  try {
    const result = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Shopify-Storefront-Access-Token': key,
      },
      body: JSON.stringify({ query, variables }),
      next: { revalidate: 60 } // Cache for 60s
    });

    const json = await result.json();

    if (json.errors) {
      console.error('GraphQL Errors:', json.errors);
      throw new Error('Failed to fetch from Shopify Storefront API');
    }

    return { status: result.status, body: json };
  } catch (error) {
    console.error('Error in storefrontFetch:', error);
    throw error;
  }
}

export async function getProducts() {
  const query = `
    query getProducts {
      products(first: 12) {
        edges {
          node {
            id
            title
            handle
            priceRange {
              minVariantPrice {
                amount
                currencyCode
              }
            }
            images(first: 1) {
              edges {
                node {
                  url
                  altText
                }
              }
            }
          }
        }
      }
    }
  `;

  const response = await storefrontFetch({ query });
  return response.body?.data?.products?.edges || [];
}
