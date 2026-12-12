describe('Weather bar', () => {
  beforeEach(() => {
    cy.visitHarness();
  });
  it('renders a bar element', () => {
    cy.get('weather-bar')
      .shadow()
      .find('div.bar')
      .should('exist');
  });
  it('hides the bar when hide_bar is set to true', () => {
    cy.configure({
      hide_bar: true
    });
    cy.get('weather-bar')
      .shadow()
      .find('div.bar')
      .should('not.exist');
  });
  it('renders an axes element', () => {
    cy.get('weather-bar')
      .shadow()
      .find('div.axes')
      .should('exist');
  });
  it('has the current number of condition blocks', () => {
    cy.get('weather-bar')
      .shadow()
      .find('div.bar > div')
      .should('have.length', 4);
  });
  const expectedConditions = [
    'Cloudy',
    'Partly cloudy',
    'Sunny',
    'Clear'
  ];
  it('has tippy tooltips on condition blocks', () => {
    cy.get('weather-bar')
      .shadow()
      .find('div.bar > div')
      .each((el, i) => {
        cy.wrap(el).invoke('attr', 'data-tippy-content')
          .should('exist')
          .and('eq', expectedConditions[i])
      });
  });

  const expectedWidths = [
    6,
    6,
    10,
    2
  ];
  const expectedColors = [
    'rgb(119, 119, 119)',
    'rgb(179, 219, 255)',
    'rgb(144, 203, 255)',
    'rgb(17, 17, 17)'
  ];

  it('has condition blocks of the correct width and color', () => {
    cy.get('weather-bar')
      .shadow()
      .find('div.bar > div')
      .each((el, i) => {
        const cs = window.getComputedStyle(el.get(0));
        const colEnd = parseInt(cs.gridColumnEnd, 10);
        const colStart = parseInt(cs.gridColumnStart, 10);
        const width = colEnd - colStart;
        expect(width).to.eq(expectedWidths[i]);

        expect(cs.backgroundColor).to.eq(expectedColors[i]);
      });
  });

  const expectedCustomColors = [
    'rgb(255, 0, 0)',
    'rgb(0, 255, 0)',
    'rgb(0, 0, 255)',
    'rgb(0, 255, 255)'
  ];

  it('uses custom colors when specified', () => {
    cy.configure({
      colors: {
        cloudy: '#FF0000',
        partlycloudy: 'rgb(0, 255, 0)',
        sunny: 'hsl(240, 100%, 50%)',
        "clear-night": 'cyan'
      }
    });
    cy.get('weather-bar')
      .shadow()
      .find('div.bar > div')
      .each((el, i) => {
        const cs = window.getComputedStyle(el.get(0));
        expect(cs.backgroundColor).to.eq(expectedCustomColors[i]);
      });
  });

  const expectedCustomObjectColors = [
    { bg: 'rgb(18, 52, 86)', fg: 'rgb(0, 0, 0)' },
    { bg: 'rgb(179, 219, 255)', fg: 'rgb(123, 45, 6)' },
    { bg: 'rgb(0, 255, 0)', fg: 'rgb(255, 0, 255)' },
    { bg: 'rgb(50, 205, 50)', fg: 'rgb(0, 0, 0)' }
  ];

  it('uses custom colors when specified as color objects', () => {
    cy.configure({
      colors: {
        cloudy: {
          background: '#123456'
        },
        partlycloudy: {
          foreground: 'rgb(123, 45, 6)'
        },
        sunny: {
          background: 'hsl(120, 100%, 50%)',
          foreground: 'magenta'
        },
        "clear-night": 'limegreen'
      }
    });
    cy.get('weather-bar')
      .shadow()
      .find('div.bar > div')
      .each((el, i) => {
        const cs = window.getComputedStyle(el.get(0));
        expect(cs.backgroundColor).to.eq(expectedCustomObjectColors[i].bg);
        expect(cs.color).to.eq(expectedCustomObjectColors[i].fg);
      });
  });
  describe('Labels', () => {
    it('shows text descriptions on condition blocks', () => {
      cy.get('weather-bar')
        .shadow()
        .find('div.bar > div > span.condition-label')
        .should('have.length', 4)
        .each((el, i) => {
          cy.wrap(el).should('have.text', expectedConditions[i]);
        });
    });
    it('hides condition labels on narrow blocks', () => {
      cy.get('weather-bar')
        .shadow()
        .find('div.bar > div')
        .first()
        .find('span.condition-label')
        .should(label => {
          const cs = window.getComputedStyle(label.get(0));
          expect(cs.width).to.eq('0px');
        });
    });
    it('shows condition labels on wider blocks', () => {
      cy.get('weather-bar')
        .shadow()
        .find('div.bar > div')
        .its(2)
        .find('span.condition-label')
        .should(label => {
          const cs = window.getComputedStyle(label.get(0));
          expect(cs.width).to.not.eq('0px');
        });
    });
  });
  describe('Icons', () => {
    beforeEach(() => {
      cy.configure({
        icons: true
      });
    });

    const expectedIcons = [
      'mdi:weather-cloudy',
      'mdi:weather-partly-cloudy',
      'mdi:weather-sunny',
      'mdi:weather-night'
    ];

    it('shows icons on condition blocks', () => {
      cy.get('weather-bar')
        .shadow()
        .find('div.bar > div > span.condition-icon')
        .should('have.length', 4)
        .find('ha-icon')
        .each((el, i) => {
          cy.wrap(el).invoke('attr', 'icon')
            .should('exist')
            .and('eq', expectedIcons[i]);
        });
    });
    it('hides condition icons on narrow blocks', () => {
      cy.get('weather-bar')
        .shadow()
        .find('div.bar > div')
        .its(3)
        .find('span.condition-icon')
        .should(icon => {
          const cs = window.getComputedStyle(icon.get(0));
          expect(cs.width).to.eq('0px');
        });
    });
    it('shows condition labels on wider blocks', () => {
      cy.get('weather-bar')
        .shadow()
        .find('div.bar > div')
        .its(2)
        .find('span.condition-icon')
        .should(icon => {
          const cs = window.getComputedStyle(icon.get(0));
          expect(cs.width).to.not.eq('0px');
        });
    });
    it('uses custom icons when specified', () => {
      const expectedIcons = [
        'mdi:customIcon1',
        'foo:bar',
        'mdi:weather-sunny',
        'mdi:weather-night'
      ];
      cy.configure({
        icons: true,
        icon_map: {
          cloudy: 'mdi:customIcon1',
          "partlycloudy": "foo:bar"
        }
      });
      cy.get('weather-bar')
        .shadow()
        .find('div.bar > div > span.condition-icon')
        .should('have.length', 4)
        .find('ha-icon')
        .each((el, i) => {
          cy.wrap(el).invoke('attr', 'icon')
            .should('exist')
            .and('eq', expectedIcons[i]);
        });
    });

  });
  describe('Icon fill', () => {
    function verifyIcons(cy, expectedIcons) {
      cy.get('weather-bar')
        .shadow()
        .find('div.bar > div > span.condition-icon')
        .should('have.length', expectedIcons.length)
        .find('ha-icon')
        .each((el, i) => {
          cy.wrap(el).invoke('attr', 'icon')
            .should('exist')
            .and('eq', expectedIcons[i]);
        });
    }

    it('fills the blocks with icons', () => {
      const expectedIcons = [
        'mdi:weather-cloudy',
        'mdi:weather-cloudy',
        'mdi:weather-cloudy',
        'mdi:weather-partly-cloudy',
        'mdi:weather-partly-cloudy',
        'mdi:weather-partly-cloudy',
        'mdi:weather-sunny',
        'mdi:weather-sunny',
        'mdi:weather-sunny',
        'mdi:weather-sunny',
        'mdi:weather-sunny',
        'mdi:weather-night'
      ];
      cy.configure({
        icons: true,
        icon_fill: 'full'
      });
      verifyIcons(cy, expectedIcons);
    });
    it('a single icon for each block', () => {
      const expectedIcons = [
        'mdi:weather-cloudy',
        'mdi:weather-partly-cloudy',
        'mdi:weather-sunny',
        'mdi:weather-night'
      ];
      cy.configure({
        icons: true,
        icon_fill: 'single'
      });
      verifyIcons(cy, expectedIcons);
    });
    it('spaces icons', () => {
      const expectedIcons = [
        'mdi:weather-cloudy',
        'mdi:weather-cloudy',
        'mdi:weather-partly-cloudy',
        'mdi:weather-partly-cloudy',
        'mdi:weather-sunny',
        'mdi:weather-sunny',
        'mdi:weather-sunny',
        'mdi:weather-night'
      ];
      cy.configure({
        icons: true,
        icon_fill: 2
      });
      verifyIcons(cy, expectedIcons);
    });
    it('shows at least one icon per block', () => {
      const expectedIcons = [
        'mdi:weather-cloudy',
        'mdi:weather-partly-cloudy',
        'mdi:weather-sunny',
        'mdi:weather-sunny',
        'mdi:weather-night'
      ];
      cy.configure({
        icons: true,
        icon_fill: 4
      });
      verifyIcons(cy, expectedIcons);
    })
  });
  describe('Axes', () => {
    it('shows the correct number of axes', () => {
      cy.get('weather-bar')
        .shadow()
        .find('div.axes > div.bar-block')
        .should('have.length', 12);
    });

    const expectedHours = [
      '5 PM',
      '7 PM',
      '9 PM',
      '11 PM',
      '1 AM',
      '3 AM'
    ];

    it('shows hour labels on axes', () => {
      cy.get('weather-bar')
        .shadow()
        .find('div.axes > div.bar-block div.hour')
        .should('have.length', 12)
        .each((el, i) => {
          if (i % 2 === 0) {
            cy.wrap(el).should('have.text', expectedHours[i / 2]);
          }
        });
    });
    it('hides hours when specified in config', () => {
      cy.configure({
        hide_hours: true
      });
      cy.get('weather-bar')
        .shadow()
        .find('div.axes > div.bar-block div.hour')
        .should('have.length', 12)
        .each((el) => {
          cy.wrap(el).should('be.empty');
        });
    });

    it('does not show date labels on axes by default', () => {
      cy.get('weather-bar')
        .shadow()
        .find('div.axes > div.bar-block div.date:not(:empty)')
        .should('have.length', 0);
    });

    const expectedDates = [
      'Jul 21',
      'Jul 21',
      'Jul 22',
      'Jul 22',
      'Jul 22',
      'Jul 22'
    ];

    it('shows all date labels on axes when specified in config', () => {
      cy.configure({
        show_date: 'all',
        label_spacing: '6',
        num_segments: '32'
      });
      cy.get('weather-bar')
        .shadow()
        .find('div.axes > div.bar-block div.date:not(:empty)')
        .should('have.length', 6)
        .each((el, i) => {
          cy.wrap(el).should('have.text', expectedDates[i]);
        });
    });

    const expectedBoundaryDates = [
      'Jul 21',
      'Jul 22',
      null,
      null,
      null,
      'Jul 23'
    ];

    it('shows date labels on day boundaries when specified in config', () => {
      cy.configure({
        show_date: 'boundary',
        label_spacing: '6',
        num_segments: '32',
        offset: '1'
      });
      cy.get('weather-bar')
        .shadow()
        .find('div.axes > div.bar-block div.date:not(:empty)')
        .should('have.length', 6)
        .each((el, i) => {
          if (expectedBoundaryDates[i]) {
            cy.wrap(el).should('have.text', expectedBoundaryDates[i]);
          } else {
            cy.wrap(el).should('contain.html', '&nbsp;');
          }
        });
    });

    const expectedTemperatures = [
      84,
      85,
      84,
      79,
      70,
      65.1
    ];

    it('shows temperature labels on axes', () => {
      cy.get('weather-bar')
        .shadow()
        .find('div.axes > div.bar-block div.temperature')
        .should('have.length', 12)
        .each((el, i) => {
          if (i % 2 === 0) {
            cy.wrap(el).should('have.text', expectedTemperatures[i / 2] + '°');
          }
        });
    });
    it('respects offset when specified config', () => {
      cy.configure({
        offset: '2',
        num_segments: '10'
      });
      cy.get('weather-bar')
        .shadow()
        .find('div.axes > div.bar-block div.temperature')
        .should('have.length', 10)
        .each((el, i) => {
          if (i % 2 === 0) {
            cy.wrap(el).should('have.text', expectedTemperatures[i / 2 + 1] + '°');
          }
        });
    });
    it('hides temperatures when specified in config', () => {
      cy.configure({
        hide_temperatures: true
      });
      cy.get('weather-bar')
        .shadow()
        .find('div.axes > div.bar-block div.temperature')
        .should('have.length', 12)
        .each((el) => {
          cy.wrap(el).should('be.empty');
        });
    });
    it('rounds temperatures to whole number when specified in config', () => {
      cy.configure({
        round_temperatures: true
      });
      cy.get('weather-bar')
        .shadow()
        .find('div.axes > div.bar-block div.temperature')
        .should('have.length', 12)
        .each((el, i) => {
          if (i % 2 === 0) {
            cy.wrap(el).should('have.text', Math.round(expectedTemperatures[i / 2]) + '°');
          }
        });
    });
    it('falls back to base temperature if temp cannot be parsed as a float when rounding is enabled', () => {
      cy.addEntity({
        'weather.nan_temp': {
          attributes: {
            forecast: [
              {
                "datetime": "2022-07-21T17:00:00+00:00",
                "precipitation": 0,
                "precipitation_probability": 0,
                "pressure": 1007,
                "wind_speed": 4.67,
                "wind_bearing": 'WSW',
                "condition": "cloudy",
                "clouds": 60,
                "temperature": Number.NaN
              },
              {
                "datetime": "2022-07-21T18:00:00+00:00",
                "precipitation": 0.35,
                "precipitation_probability": 0,
                "pressure": 1007,
                "wind_speed": 6.16,
                "wind_bearing": 'W',
                "condition": "cloudy",
                "clouds": 75,
                "temperature": Number.NaN
              },
              {
                "datetime": "2022-07-21T19:00:00+00:00",
                "precipitation": 0,
                "precipitation_probability": 0,
                "pressure": 1007,
                "wind_speed": 6.07,
                "wind_bearing": 'WSW',
                "condition": "cloudy",
                "clouds": 60,
                "temperature": Number.NaN
              },
              {
                "datetime": "2022-07-21T20:00:00+00:00",
                "precipitation": 1.3,
                "precipitation_probability": 1,
                "pressure": 1007,
                "wind_speed": 5.9,
                "wind_bearing": 'W',
                "condition": "partlycloudy",
                "clouds": 49,
                "temperature": Number.NaN
              },
              {
                "datetime": "2022-07-21T21:00:00+00:00",
                "precipitation": 0,
                "precipitation_probability": 1,
                "pressure": 1007,
                "wind_speed": 5.78,
                "wind_bearing": 'WNW',
                "condition": "partlycloudy",
                "clouds": 34,
                "temperature": Number.NaN
              },
              {
                "datetime": "2022-07-21T22:00:00+00:00",
                "precipitation": 0,
                "precipitation_probability": 1,
                "pressure": 1008,
                "wind_speed": 5.06,
                "wind_bearing": 'WNW',
                "condition": "partlycloudy",
                "clouds": 19,
                "temperature": Number.NaN
              },
              {
                "datetime": "2022-07-21T23:00:00+00:00",
                "precipitation": 0,
                "precipitation_probability": 1,
                "pressure": 1008,
                "wind_speed": 6.39,
                "wind_bearing": 'NW',
                "condition": "sunny",
                "clouds": 4,
                "temperature": Number.NaN
              }
            ]
          }
        }
      });
      cy.configure({
        entity: 'weather.nan_temp',
        num_segments: '4',
        round_temperatures: true
      });
      cy.get('weather-bar')
        .shadow()
        .find('div.axes > div.bar-block div.temperature')
        .should('have.length', 4)
        .each((el, i) => {
          if (i % 2 === 0) {
            cy.wrap(el).should('have.text', 'NaN°');
          }
        });
    });
    it('does not show negative zero when rounding temperatures between -0.5 and 0', () => {
      const temperatures = [-0.4, -0.1, -0.5, -0.6];
      cy.addEntity({
        'weather.negative_zero': {
          attributes: {
            forecast: temperatures.map((temperature, i) => ({
              "datetime": `2022-07-21T${17 + i}:00:00+00:00`,
              "precipitation": 0,
              "precipitation_probability": 0,
              "pressure": 1007,
              "wind_speed": 4.67,
              "wind_bearing": 'WSW',
              "condition": "cloudy",
              "clouds": 60,
              temperature
            }))
          }
        }
      });
      cy.configure({
        entity: 'weather.negative_zero',
        num_segments: '4',
        label_spacing: '1',
        round_temperatures: true
      });
      cy.get('weather-bar')
        .shadow()
        .find('div.axes > div.bar-block div.temperature')
        .then(els => {
          expect([...els].map(el => el.textContent)).to.deep.equal(['0°', '0°', '0°', '-1°']);
        });
    });
    it('spaces labels as specified in config', () => {
      cy.configure({
        label_spacing: '4'
      });
      cy.get('weather-bar')
        .shadow()
        .find('div.axes > div.bar-block div.hour:not(:empty)')
        .should('have.length', 3);
      cy.get('weather-bar')
        .shadow()
        .find('div.axes > div.bar-block div.temperature:not(:empty)')
        .should('have.length', 3);
    });
    it('automatically reduces labels only when the card is narrow', () => {
      cy.configure({
        label_spacing: '1',
        auto_label_spacing: true,
      });
      cy.get('weather-bar')
        .shadow()
        .find('div.axes > div.bar-block div.hour:not(:empty)')
        .should('have.length', 6);

      cy.get('#wrapper').invoke('css', 'max-width', '900px');
      cy.get('weather-bar')
        .shadow()
        .find('div.axes > div.bar-block div.hour:not(:empty)')
        .should('have.length', 12);
    });
    it('does not show wind speed/direction by default', () => {
      cy.get('weather-bar')
        .shadow()
        .find('div.axes > div.bar-block div.wind')
        .should('have.length', 12)
        .each((el) => {
          cy.wrap(el).should('be.empty');
        });
    });

    const expectedWindSpeeds = [
      5,
      6,
      6,
      6,
      4,
      4
    ];
    const expectedWindDirections = [
      'WSW',
      'WSW',
      'WNW',
      'NW',
      'WNW',
      'WNW'
    ];
    const expectedWindBearings = [
      255,
      258,
      297,
      304,
      290,
      285
    ];

    it('shows wind speed/direction if specified in config', () => {
      cy.configure({
        show_wind: 'true'
      });
      cy.get('weather-bar')
        .shadow()
        .find('div.axes > div.bar-block div.wind')
        .should('have.length', 12)
        .each((el, i) => {
          if (i % 2 === 0) {
            cy.wrap(el).should('have.text', `${expectedWindSpeeds[i / 2]} mph${expectedWindDirections[i / 2]}`);
          }
        });
    });

    it('shows wind speed if specified in config', () => {
      cy.configure({
        show_wind: 'speed'
      });
      cy.get('weather-bar')
        .shadow()
        .find('div.axes > div.bar-block div.wind')
        .should('have.length', 12)
        .each((el, i) => {
          if (i % 2 === 0) {
            cy.wrap(el).should('have.text', `${expectedWindSpeeds[i / 2]} mph`);
          }
        });
    });

    it('shows wind direction if specified in config', () => {
      cy.configure({
        show_wind: 'direction'
      });
      cy.get('weather-bar')
        .shadow()
        .find('div.axes > div.bar-block div.wind')
        .should('have.length', 12)
        .each((el, i) => {
          if (i % 2 === 0) {
            cy.wrap(el).should('have.text', `${expectedWindDirections[i / 2]}`);
          }
        });
    });

    it('shows wind barbs if specified in config', () => {
      cy.configure({
        show_wind: 'barb'
      });
      cy.get('weather-bar')
        .shadow()
        .find('div.axes > div.bar-block div.wind span')
        .should('have.length', 6)
        .each((el, i) => {
          cy.wrap(el).should('have.attr', 'title', `${expectedWindSpeeds[i]} mph ${expectedWindDirections[i]}`)
            .find('svg').should('exist')
            .and('have.attr', 'style', `transform:rotate(${expectedWindBearings[i]}deg);`);
        });
    });

    it('does not rotate calm barb', () => {
      cy.addEntity({
        'weather.calm_start': {
          attributes: {
            wind_speed_unit: 'mph',
            forecast: [
              {
                "datetime": "2022-07-21T17:00:00+00:00",
                "precipitation": 0,
                "precipitation_probability": 0,
                "pressure": 1007,
                "wind_speed": 0.67,
                "wind_bearing": 123,
                "condition": "cloudy",
                "clouds": 60,
                "temperature": 84
              },
              {
                "datetime": "2022-07-21T18:00:00+00:00",
                "precipitation": 0.35,
                "precipitation_probability": 0,
                "pressure": 1007,
                "wind_speed": 0.07,
                "wind_bearing": 123,
                "condition": "cloudy",
                "clouds": 75,
                "temperature": 85
              },
              {
                "datetime": "2022-07-21T19:00:00+00:00",
                "precipitation": 0,
                "precipitation_probability": 0,
                "pressure": 1007,
                "wind_speed": 0,
                "wind_bearing": 123,
                "condition": "cloudy",
                "clouds": 60,
                "temperature": 85
              },
              {
                "datetime": "2022-07-21T20:00:00+00:00",
                "precipitation": 1.3,
                "precipitation_probability": 1,
                "pressure": 1007,
                "wind_speed": 2.2369362921, // 1 m/s
                "wind_bearing": 304,
                "condition": "partlycloudy",
                "clouds": 49,
                "temperature": 84
              },
              {
                "datetime": "2022-07-21T21:00:00+00:00",
                "precipitation": 0,
                "precipitation_probability": 1,
                "pressure": 1007,
                "wind_speed": 5.78,
                "wind_bearing": 290,
                "condition": "partlycloudy",
                "clouds": 34,
                "temperature": 84
              },
              {
                "datetime": "2022-07-21T22:00:00+00:00",
                "precipitation": 0,
                "precipitation_probability": 1,
                "pressure": 1008,
                "wind_speed": 5.06,
                "wind_bearing": 285,
                "condition": "partlycloudy",
                "clouds": 19,
                "temperature": 83
              }
            ]
          }
        }
      });
      cy.configure({
        entity: 'weather.calm_start',
        num_segments: '6',
        label_spacing: '1',
        show_wind: 'barb'
      });
      cy.get('weather-bar')
        .shadow()
        .find('div.axes > div.bar-block div.wind span')
        .should('have.length', 6)
        .each((el, i) => {
          cy.wrap(el).find('svg').as(`wind-${i}`).should('exist');
          if (i > 2) {
            cy.get(`@wind-${i}`).should('have.attr', 'style', `transform:rotate(${expectedWindBearings[i]}deg);`);
          } else {
            cy.get(`@wind-${i}`).should('have.attr', 'style', 'margin-top:-10px;');
          }
        });
    });

    it('shows wind barbs along with speed if specified in config', () => {
      cy.configure({
        show_wind: 'barb-and-speed'
      });
      cy.get('weather-bar')
        .shadow()
        .find('div.axes > div.bar-block div.wind')
        .should('have.length', 12)
        .each((el, i) => {
          if (i % 2 === 0) {
            cy.wrap(el).should('contain.text', `${expectedWindSpeeds[i / 2]}`);
          }
        })
        .find('span')
        .each((el, i) => {
          cy.wrap(el).should('have.attr', 'title', `${expectedWindSpeeds[i]} mph ${expectedWindDirections[i]}`)
            .find('svg').should('exist')
            .and('have.attr', 'style', `transform:rotate(${expectedWindBearings[i]}deg);`);
        });
    });

    it('shows wind barbs along with direction if specified in config', () => {
      cy.configure({
        show_wind: 'barb-and-direction'
      });
      cy.get('weather-bar')
        .shadow()
        .find('div.axes > div.bar-block div.wind')
        .should('have.length', 12)
        .each((el, i) => {
          if (i % 2 === 0) {
            cy.wrap(el).should('contain.text', `${expectedWindDirections[i / 2]}`);
          }
        })
        .find('span')
        .each((el, i) => {
          cy.wrap(el).should('have.attr', 'title', `${expectedWindSpeeds[i]} mph ${expectedWindDirections[i]}`)
            .find('svg').should('exist')
            .and('have.attr', 'style', `transform:rotate(${expectedWindBearings[i]}deg);`);
        });
    });

    it('shows wind barbs along with speed and direction if specified in config', () => {
      cy.configure({
        show_wind: 'barb-speed-and-direction'
      });
      cy.get('weather-bar')
        .shadow()
        .find('div.axes > div.bar-block div.wind')
        .should('have.length', 12)
        .each((el, i) => {
          if (i % 2 === 0) {
            cy.wrap(el).should('contain.text', `${expectedWindSpeeds[i / 2]} mph${expectedWindDirections[i / 2]}`);
          }
        })
        .find('span')
        .each((el, i) => {
          cy.wrap(el).should('have.attr', 'title', `${expectedWindSpeeds[i]} mph ${expectedWindDirections[i]}`)
            .find('svg').should('exist')
            .and('have.attr', 'style', `transform:rotate(${expectedWindBearings[i]}deg);`);
        });
    });

    it('supports wind bearing specified as a string', () => {
      cy.addEntity(WIND_BEARING_STRING_DATA);
      cy.configure({
        entity: 'weather.wind_bearing_string',
        num_segments: '6',
        show_wind: 'direction'
      });

      cy.get('weather-bar')
        .shadow()
        .find('div.axes > div.bar-block div.wind')
        .should('have.length', 6)
        .each((el, i) => {
          if (i % 2 === 0) {
            cy.wrap(el).should('have.text', `${expectedWindDirections[i / 2]}`);
          }
        });
    });

    it('supports wind barbs when wind bearing specified as a string', () => {
      cy.addEntity(WIND_BEARING_STRING_DATA);
      cy.configure({
        entity: 'weather.wind_bearing_string',
        num_segments: '6',
        show_wind: 'barb'
      });
      const expectedWindBearings = [
        247.5,
        247.5,
        292.5,
      ];

      cy.get('weather-bar')
        .shadow()
        .find('div.axes > div.bar-block div.wind')
        .should('have.length', 6)
        .each((el, i) => {
          if (i % 2 === 0) {
            cy.wrap(el).find('svg').should('exist')
              .and('have.attr', 'style', `transform:rotate(${expectedWindBearings[i / 2]}deg);`);
          }
        });
    });

    it('supports wind barbs with speed and direction when wind bearing specified as a string', () => {
      cy.addEntity(WIND_BEARING_STRING_DATA);
      cy.configure({
        entity: 'weather.wind_bearing_string',
        num_segments: '6',
        show_wind: 'barb-speed-and-direction'
      });
      const expectedWindSpeeds = [
        5,
        6,
        6,
      ];
      const expectedWindDirections = [
        'WSW',
        'WSW',
        'WNW',
      ];
      const expectedWindBearings = [
        247.5,
        247.5,
        292.5,
      ];

      cy.get('weather-bar')
        .shadow()
        .find('div.axes > div.bar-block div.wind')
        .should('have.length', 6)
        .each((el, i) => {
          if (i % 2 === 0) {
            cy.wrap(el).should('contain.text', `${expectedWindSpeeds[i / 2]} mph${expectedWindDirections[i / 2]}`)
              .find('svg').should('exist')
              .and('have.attr', 'style', `transform:rotate(${expectedWindBearings[i / 2]}deg);`);
          }
        })
    });

    it('handles undefined wind bearing', () => {
      cy.addEntity({
        'weather.undefined_wind_bearing': {
          attributes: {
            forecast: [
              {
                "datetime": "2022-07-21T17:00:00+00:00",
                "precipitation": 0,
                "precipitation_probability": 0,
                "pressure": 1007,
                "wind_speed": 4.67,
                // @ts-expect-error testing undefined wind_bearing
                "wind_bearing": undefined,
                "condition": "cloudy",
                "clouds": 60,
                "temperature": 84
              },
              {
                "datetime": "2022-07-21T18:00:00+00:00",
                "precipitation": 0.35,
                "precipitation_probability": 0,
                "pressure": 1007,
                "wind_speed": 6.07,
                // @ts-expect-error testing undefined wind_bearing
                "wind_bearing": undefined,
                "condition": "cloudy",
                "clouds": 75,
                "temperature": 85
              },
              {
                "datetime": "2022-07-21T19:00:00+00:00",
                "precipitation": 0,
                "precipitation_probability": 0,
                "pressure": 1007,
                "wind_speed": 6.16,
                // @ts-expect-error testing undefined wind_bearing
                "wind_bearing": undefined,
                "condition": "cloudy",
                "clouds": 60,
                "temperature": 85
              },
              {
                "datetime": "2022-07-21T20:00:00+00:00",
                "precipitation": 1.3,
                "precipitation_probability": 1,
                "pressure": 1007,
                "wind_speed": 5.9,
                // @ts-expect-error testing undefined wind_bearing
                "wind_bearing": undefined,
                "condition": "partlycloudy",
                "clouds": 49,
                "temperature": 84
              },
              {
                "datetime": "2022-07-21T21:00:00+00:00",
                "precipitation": 0,
                "precipitation_probability": 1,
                "pressure": 1007,
                "wind_speed": 5.78,
                // @ts-expect-error testing undefined wind_bearing
                "wind_bearing": undefined,
                "condition": "partlycloudy",
                "clouds": 34,
                "temperature": 84
              },
              {
                "datetime": "2022-07-21T22:00:00+00:00",
                "precipitation": 0,
                "precipitation_probability": 1,
                "pressure": 1008,
                "wind_speed": 5.06,
                // @ts-expect-error testing undefined wind_bearing
                "wind_bearing": undefined,
                "condition": "partlycloudy",
                "clouds": 19,
                "temperature": 83
              },
              {
                "datetime": "2022-07-21T23:00:00+00:00",
                "precipitation": 0,
                "precipitation_probability": 1,
                "pressure": 1008,
                "wind_speed": 6.39,
                // @ts-expect-error testing undefined wind_bearing
                "wind_bearing": undefined,
                "condition": "sunny",
                "clouds": 4,
                "temperature": 79
              }
            ]
          }
        }
      });
      cy.configure({
        entity: 'weather.undefined_wind_bearing',
        num_segments: '4',
        show_wind: 'direction'
      });
      cy.get('weather-bar')
        .shadow()
        .find('div.axes > div.bar-block div.wind')
        .should('have.length', 4)
        .each((el) => {
          cy.wrap(el).should('be.empty');
        });
    });

    it('localizes wind bearing when entity provides as a string', () => {
      cy.addEntity({
        'weather.wind_bearing_string': {
          attributes: {
            forecast: [
              {
                "datetime": "2022-07-21T17:00:00+00:00",
                "precipitation": 0,
                "precipitation_probability": 0,
                "pressure": 1007,
                "wind_speed": 4.67,
                "wind_bearing": 'WSW',
                "condition": "cloudy",
                "clouds": 60,
                "temperature": 84
              },
              {
                "datetime": "2022-07-21T18:00:00+00:00",
                "precipitation": 0.35,
                "precipitation_probability": 0,
                "pressure": 1007,
                "wind_speed": 6.07,
                "wind_bearing": 'WSW',
                "condition": "cloudy",
                "clouds": 75,
                "temperature": 85
              },
              {
                "datetime": "2022-07-21T19:00:00+00:00",
                "precipitation": 0,
                "precipitation_probability": 0,
                "pressure": 1007,
                "wind_speed": 6.16,
                "wind_bearing": 'W',
                "condition": "cloudy",
                "clouds": 60,
                "temperature": 85
              },
              {
                "datetime": "2022-07-21T20:00:00+00:00",
                "precipitation": 1.3,
                "precipitation_probability": 1,
                "pressure": 1007,
                "wind_speed": 5.9,
                "wind_bearing": 'W',
                "condition": "partlycloudy",
                "clouds": 49,
                "temperature": 84
              },
              {
                "datetime": "2022-07-21T21:00:00+00:00",
                "precipitation": 0,
                "precipitation_probability": 1,
                "pressure": 1007,
                "wind_speed": 5.78,
                "wind_bearing": 'ENE',
                "condition": "partlycloudy",
                "clouds": 34,
                "temperature": 84
              },
              {
                "datetime": "2022-07-21T22:00:00+00:00",
                "precipitation": 0,
                "precipitation_probability": 1,
                "pressure": 1008,
                "wind_speed": 5.06,
                "wind_bearing": 'ENE',
                "condition": "partlycloudy",
                "clouds": 19,
                "temperature": 83
              },
              {
                "datetime": "2022-07-21T23:00:00+00:00",
                "precipitation": 0,
                "precipitation_probability": 1,
                "pressure": 1008,
                "wind_speed": 6.39,
                "wind_bearing": 'NW',
                "condition": "sunny",
                "clouds": 4,
                "temperature": 79
              }
            ]
          }
        }
      });

      cy.configure({
        entity: 'weather.wind_bearing_string',
        num_segments: '6',
        show_wind: 'direction',
        language: 'nl'
      });

      const expectedDutchWindDirections = [
        'WZW',
        'W',
        'ONO'
      ];

      cy.get('weather-bar')
        .shadow()
        .find('div.axes > div.bar-block div.wind')
        .should('have.length', 6)
        .each((el, i) => {
          if (i % 2 === 0) {
            cy.wrap(el).should('have.text', `${expectedDutchWindDirections[i / 2]}`);
          }
        });
    });

    it('falls back to string wind bearings when string is not an expected direction acronym', () => {
      cy.addEntity({
        'weather.wind_bearing_string': {
          attributes: {
            forecast: [
              {
                "datetime": "2022-07-21T17:00:00+00:00",
                "precipitation": 0,
                "precipitation_probability": 0,
                "pressure": 1007,
                "wind_speed": 4.67,
                "wind_bearing": 'ABC',
                "condition": "cloudy",
                "clouds": 60,
                "temperature": 84
              },
              {
                "datetime": "2022-07-21T18:00:00+00:00",
                "precipitation": 0.35,
                "precipitation_probability": 0,
                "pressure": 1007,
                "wind_speed": 6.07,
                "wind_bearing": 'ABC',
                "condition": "cloudy",
                "clouds": 75,
                "temperature": 85
              },
              {
                "datetime": "2022-07-21T19:00:00+00:00",
                "precipitation": 0,
                "precipitation_probability": 0,
                "pressure": 1007,
                "wind_speed": 6.16,
                "wind_bearing": 'DEF',
                "condition": "cloudy",
                "clouds": 60,
                "temperature": 85
              },
              {
                "datetime": "2022-07-21T20:00:00+00:00",
                "precipitation": 1.3,
                "precipitation_probability": 1,
                "pressure": 1007,
                "wind_speed": 5.9,
                "wind_bearing": 'DEF',
                "condition": "partlycloudy",
                "clouds": 49,
                "temperature": 84
              },
              {
                "datetime": "2022-07-21T21:00:00+00:00",
                "precipitation": 0,
                "precipitation_probability": 1,
                "pressure": 1007,
                "wind_speed": 5.78,
                "wind_bearing": 'GHI',
                "condition": "partlycloudy",
                "clouds": 34,
                "temperature": 84
              },
              {
                "datetime": "2022-07-21T22:00:00+00:00",
                "precipitation": 0,
                "precipitation_probability": 1,
                "pressure": 1008,
                "wind_speed": 5.06,
                "wind_bearing": 'GHI',
                "condition": "partlycloudy",
                "clouds": 19,
                "temperature": 83
              },
              {
                "datetime": "2022-07-21T23:00:00+00:00",
                "precipitation": 0,
                "precipitation_probability": 1,
                "pressure": 1008,
                "wind_speed": 6.39,
                "wind_bearing": 'JKL',
                "condition": "sunny",
                "clouds": 4,
                "temperature": 79
              }
            ]
          }
        }
      });

      cy.configure({
        entity: 'weather.wind_bearing_string',
        num_segments: '6',
        show_wind: 'direction',
        language: 'nl'
      });

      const expectedFakeWindDirections = [
        'ABC',
        'DEF',
        'GHI'
      ];

      cy.get('weather-bar')
        .shadow()
        .find('div.axes > div.bar-block div.wind')
        .should('have.length', 6)
        .each((el, i) => {
          if (i % 2 === 0) {
            cy.wrap(el).should('have.text', `${expectedFakeWindDirections[i / 2]}`);
          }
        });
    });

    it('does not show precipitation by default', () => {
      cy.get('weather-bar')
        .shadow()
        .find('div.axes > div.bar-block div.precipitation')
        .should('have.length', 12)
        .each((el) => {
          cy.wrap(el).should('be.empty');
        });
    });

    const expectedPrecipitation = [
      0.35,
      0.35,
      1.3,
      1.3,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
    ];

    it('shows precipitation if specified in config', () => {
      cy.configure({
        show_precipitation_amounts: true,
        label_spacing: '1'
      });
      cy.get('weather-bar')
        .shadow()
        .find('div.axes > div.bar-block div.precipitation')
        .should('have.length', 12)
        .each((el, i) => {
          if (expectedPrecipitation[i] === 0) {
            cy.wrap(el).should('be.empty');
          } else {
            cy.wrap(el).should('have.text', `${expectedPrecipitation[i]} in`);
          }
        });
    });

    it('shows and aggregates precipitation if specified in config', () => {
      cy.configure({
        show_precipitation_amounts: true,
        label_spacing: '2'
      });
      cy.get('weather-bar')
        .shadow()
        .find('div.axes > div.bar-block div.precipitation')
        .should('have.length', 12)
        .each((el, i) => {
          if (i % 2 === 0) {
            if (expectedPrecipitation[i] + expectedPrecipitation[i + 1] === 0) {
              cy.wrap(el).should('be.empty');
            } else {
              cy.wrap(el).should('have.text', `${expectedPrecipitation[i] + expectedPrecipitation[i + 1]} in`);
            }
          }
          else {
            cy.wrap(el).should('be.empty');
          }
        });
    });

    const expectedPrecipitationProbability = [
      75,
      75,
      100,
      100,
      15,
      15,
      0,
      0,
      5,
      5,
      0,
      0,
    ];

    it('shows precipitation probability if specified in config', () => {
      cy.configure({
        show_precipitation_probability: true,
        label_spacing: '1'
      });
      cy.get('weather-bar')
        .shadow()
        .find('div.axes > div.bar-block div.precipitation')
        .should('have.length', 12)
        .each((el, i) => {
          if (expectedPrecipitationProbability[i] === 0) {
            cy.wrap(el.text()).should('be.empty');
          } else {
            cy.wrap(el).should('have.text', `${expectedPrecipitationProbability[i]}%`)
              .find('span')
              .should('have.attr', 'title', `${expectedPrecipitationProbability[i]}% chance of precipitation`);
          }
        });
    });

    const aggregateProbability = (first: number, second: number): number =>
      Math.round(100 * (1 - (1 - first / 100) * (1 - second / 100)));

    it('shows aggregated precipitation probability if specified in config', () => {
      cy.configure({
        show_precipitation_probability: true,
        label_spacing: '2',
        num_segments: '5',
      });
      cy.get('weather-bar')
        .shadow()
        .find('div.axes > div.bar-block div.precipitation')
        .should('have.length', 5)
        .each((el, i) => {
          if (i % 2 !== 0) {
            cy.wrap(el).should('be.empty');
          }
          else {
            const firstProbability = expectedPrecipitationProbability[i];
            const secondProbability = expectedPrecipitationProbability[i + 1];
            const expectedExpectedProbability = i < 4 ? aggregateProbability(firstProbability, secondProbability) : firstProbability;
            if (expectedExpectedProbability === 0) {
              cy.wrap(el.text()).should('be.empty');
            } else {
              cy.wrap(el).should(
                'have.text',
                `${expectedExpectedProbability}%`
              )
                .find('span')
                .should(
                  'have.attr',
                  'title',
                  `${expectedExpectedProbability}% chance of precipitation`
                );
            }
          }
        });
    });

    it('places icon and precipitation around the segment marker on the bar', () => {
      cy.configure({
        icons: true,
        num_segments: '4',
        label_spacing: '2',
        show_precipitation_amounts: true,
        show_precipitation_probability: true,
        precipitation_on_bar: true,
        precipitation_amount_font_size: 13,
        precipitation_probability_font_size: 9,
      });

      cy.get('weather-bar')
        .shadow()
        .find('.bar-overlay-item')
        .should('have.length', 4)
        .eq(0)
        .should('have.attr', 'aria-label')
        .and('contain', 'Cloudy')
        .and('contain', '0.7 in')
        .and('contain', '94% chance of precipitation');

      cy.get('weather-bar')
        .shadow()
        .find('.bar-overlay-item')
        .eq(0)
        .then(item => {
          const itemRect = item.get(0).getBoundingClientRect();
          const iconRect = item.find('ha-icon').get(0).getBoundingClientRect();
          const valuesRect = item.find('.bar-precipitation-stack').get(0).getBoundingClientRect();
          const markerCenter = itemRect.left + itemRect.width / 2;
          const gapCenter = (iconRect.right + valuesRect.left) / 2;
          expect(Math.abs(markerCenter - gapCenter)).to.be.lessThan(0.6);
        });

      cy.get('weather-bar')
        .shadow()
        .find('.bar-precipitation-amount')
        .first()
        .should('have.css', 'font-size', '13px');
      cy.get('weather-bar')
        .shadow()
        .find('.bar-precipitation-probability')
        .first()
        .should('have.css', 'font-size', '9px');
      cy.get('weather-bar')
        .shadow()
        .find('div.axes > div.bar-block div.precipitation')
        .each(el => cy.wrap(el).should('be.empty'));
    });

    it('shows segment icons on the precipitation bar without a separate icons setting', () => {
      cy.configure({
        icons: false,
        num_segments: '2',
        label_spacing: '1',
        show_precipitation_amounts: true,
        precipitation_on_bar: true,
      });
      cy.get('weather-bar')
        .shadow()
        .find('.bar-overlay-item ha-icon')
        .should('have.length', 2);
      cy.get('weather-bar')
        .shadow()
        .find('.bar > div .condition-label')
        .should('not.exist');
    });
  });
});

const WIND_BEARING_STRING_DATA: Record<string, Cypress.WeatherEntity> = {
  'weather.wind_bearing_string': {
    attributes: {
      wind_speed_unit: "mph",
      forecast: [
        {
          "datetime": "2022-07-21T17:00:00+00:00",
          "precipitation": 0,
          "precipitation_probability": 0,
          "pressure": 1007,
          "wind_speed": 4.67,
          "wind_bearing": 'WSW',
          "condition": "cloudy",
          "clouds": 60,
          "temperature": 84
        },
        {
          "datetime": "2022-07-21T18:00:00+00:00",
          "precipitation": 0.35,
          "precipitation_probability": 0,
          "pressure": 1007,
          "wind_speed": 6.16,
          "wind_bearing": 'W',
          "condition": "cloudy",
          "clouds": 75,
          "temperature": 85
        },
        {
          "datetime": "2022-07-21T19:00:00+00:00",
          "precipitation": 0,
          "precipitation_probability": 0,
          "pressure": 1007,
          "wind_speed": 6.07,
          "wind_bearing": 'WSW',
          "condition": "cloudy",
          "clouds": 60,
          "temperature": 85
        },
        {
          "datetime": "2022-07-21T20:00:00+00:00",
          "precipitation": 1.3,
          "precipitation_probability": 1,
          "pressure": 1007,
          "wind_speed": 5.9,
          "wind_bearing": 'W',
          "condition": "partlycloudy",
          "clouds": 49,
          "temperature": 84
        },
        {
          "datetime": "2022-07-21T21:00:00+00:00",
          "precipitation": 0,
          "precipitation_probability": 1,
          "pressure": 1007,
          "wind_speed": 5.78,
          "wind_bearing": 'WNW',
          "condition": "partlycloudy",
          "clouds": 34,
          "temperature": 84
        },
        {
          "datetime": "2022-07-21T22:00:00+00:00",
          "precipitation": 0,
          "precipitation_probability": 1,
          "pressure": 1008,
          "wind_speed": 5.06,
          "wind_bearing": 'WNW',
          "condition": "partlycloudy",
          "clouds": 19,
          "temperature": 83
        },
        {
          "datetime": "2022-07-21T23:00:00+00:00",
          "precipitation": 0,
          "precipitation_probability": 1,
          "pressure": 1008,
          "wind_speed": 6.39,
          "wind_bearing": 'NW',
          "condition": "sunny",
          "clouds": 4,
          "temperature": 79
        }
      ]
    }
  }
};
