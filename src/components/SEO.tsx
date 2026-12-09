import { Helmet } from 'react-helmet-async';

type JsonLd = Record<string, unknown>;

interface SEOProps {
  title: string;
  description: string;
  image?: string;
  path?: string;
  type?: 'website' | 'article';
  noindex?: boolean;
  jsonLd?: JsonLd | JsonLd[];
  keywords?: string;
}

const SITE_URL = 'https://www.activefox.vn';
const DEFAULT_IMAGE = `${SITE_URL}/og-image-v2.jpg`;

export function SEO({
  title,
  description,
  image = DEFAULT_IMAGE,
  path = '',
  type = 'website',
  noindex = false,
  jsonLd,
  keywords,
}: SEOProps) {
  const fullUrl = `${SITE_URL}${path}`;
  const schemas = jsonLd ? (Array.isArray(jsonLd) ? jsonLd : [jsonLd]) : [];

  return (
    <Helmet>
      <title>{title}</title>
      <meta name="description" content={description} />
      {keywords && <meta name="keywords" content={keywords} />}
      <meta name="robots" content={noindex ? 'noindex,nofollow' : 'index,follow,max-image-preview:large,max-snippet:-1'} />
      <link rel="canonical" href={fullUrl} />
      <html lang="vi" />

      <meta property="og:type" content={type} />
      <meta property="og:url" content={fullUrl} />
      <meta property="og:title" content={title} />
      <meta property="og:description" content={description} />
      <meta property="og:image" content={image} />
      <meta property="og:locale" content="vi_VN" />
      <meta property="og:site_name" content="Active Fox" />

      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:url" content={fullUrl} />
      <meta name="twitter:title" content={title} />
      <meta name="twitter:description" content={description} />
      <meta name="twitter:image" content={image} />

      {schemas.map((schema, i) => (
        <script key={i} type="application/ld+json">
          {JSON.stringify(schema)}
        </script>
      ))}
    </Helmet>
  );
}
