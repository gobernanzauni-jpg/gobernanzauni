/** @type {import('tailwindcss').Config} */
export default {
    darkMode: ["class"],
    content: ["./index.html", "./src/**/*.{ts,tsx,js,jsx}"],
  theme: {
  	extend: {
  		borderRadius: {
  			lg: 'var(--radius)',
  			md: 'calc(var(--radius) - 2px)',
  			sm: 'calc(var(--radius) - 4px)'
			
  		},
		
  		colors: {
  			// Marca UNI
  			brand: {
  				900: '#7B2D2D',
  				800: '#943636',
  				700: '#A83535',
  				600: '#C43E3E',
  				200: '#EBC9C9',
  				100: '#F7E4E4',
  				50:  '#FDF2F2',
  			},
  			// Grafito cálido (relleno de botones secondary/cancel — combina con el crema surface-bg)
  			graphite: {
  				800: '#44403C',
  				700: '#57534E',
  				300: '#D6D3D1',
  				200: '#E7E5E4',
  			},
  			// Campos de formulario (input/select/textarea)
  			field: {
  				bg:     '#EEF2F7',
  				border: '#CBD8E8',
  				focus:  '#5B8DEF',
  			},
  			// Acciones
  			action: {
  				primary:   '#E8672A',
  				hover:     '#D55A1F',
  				secondary: '#1B6B3A',
  				secHover:  '#155A30',
  			},
  			// Semántica
  			success: '#16A34A',
  			warning: '#F59E0B',
  			danger:  '#DC2626',
  			info:    '#2563EB',
  			// Superficies
  			surface: {
  				bg:     '#FAF9F7',
  				card:   '#FFFFFF',
  				muted:  '#F5F3F0',
  				border: '#E5E2DD',
  				hover:  '#F0EDEA',
  			},
  			// Texto
  			text: {
  				primary:   '#1A1A1A',
  				secondary: '#6B6560',
  				muted:     '#9C9590',
  				inverse:   '#FFFFFF',
  			},
  			background: 'hsl(var(--background))',
  			foreground: 'hsl(var(--foreground))',
  			card: {
  				DEFAULT: 'hsl(var(--card))',
  				foreground: 'hsl(var(--card-foreground))'
				
  			},
  			popover: {
  				DEFAULT: 'hsl(var(--popover))',
  				foreground: 'hsl(var(--popover-foreground))'
  			},
  			primary: {
  				DEFAULT: 'hsl(var(--primary))',
  				foreground: 'hsl(var(--primary-foreground))'
  			},
  			secondary: {
  				DEFAULT: 'hsl(var(--secondary))',
  				foreground: 'hsl(var(--secondary-foreground))'
  			},
  			muted: {
  				DEFAULT: 'hsl(var(--muted))',
  				foreground: 'hsl(var(--muted-foreground))'
  			},
  			accent: {
  				DEFAULT: 'hsl(var(--accent))',
  				foreground: 'hsl(var(--accent-foreground))'
  			},
  			destructive: {
  				DEFAULT: 'hsl(var(--destructive))',
  				foreground: 'hsl(var(--destructive-foreground))'
  			},
  			border: 'hsl(var(--border))',
  			input: 'hsl(var(--input))',
  			ring: 'hsl(var(--ring))',
  			chart: {
  				'1': 'hsl(var(--chart-1))',
  				'2': 'hsl(var(--chart-2))',
  				'3': 'hsl(var(--chart-3))',
  				'4': 'hsl(var(--chart-4))',
  				'5': 'hsl(var(--chart-5))'
  			}
  		},
		spacing: {
				'6_5px': '6.5px'
		},

  		keyframes: {
  			'accordion-down': {
  				from: {
  					height: '0'
  				},
  				to: {
  					height: 'var(--radix-accordion-content-height)'
  				}
  			},
  			'accordion-up': {
  				from: {
  					height: 'var(--radix-accordion-content-height)'
  				},
  				to: {
  					height: '0'
  				}
  			}
  		},
  		animation: {
  			'accordion-down': 'accordion-down 0.2s ease-out',
  			'accordion-up': 'accordion-up 0.2s ease-out'
  		}
  	}
  },
  plugins: [require("tailwindcss-animate")],
}

