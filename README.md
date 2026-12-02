# At-Home Recipe Finder: Responsibilities

Who is working on what. If you need to change something in someone else's area (an endpoint's URL or response, or the schema), check with them first.

(File names and web routes don't necessarily have to be what they are here. They are just descriptors for what the step does)

| Role | Name | Area |
|---|---|---|
| Frontend | Hailey | All pages in the web client |
| Backend A | Brennan | Pantry and shopping |
| Backend B | Mike | Recipes, cooking, and reports |

---

## Shared (Backend A + B)

- [ ] Express server setup and route mounting
- [ ] MySQL connection pool
- [ ] Common error response format (`{ "error": "message" }`)

---

## Frontend

Build each page and connect it to the endpoints listed beside it.

- [X] **Home**: cookable recipes, "almost there" recipes, expiring soon, use-it-up suggestions
  - Uses `GET /api/recipes/cookable`, `GET /api/recipes/almost`, `GET /api/inventory/expiring`, `GET /api/recipes/use-it-up`
- [X] **Pantry**: view inventory by location; add, edit and remove batches and ingredients
  - Uses `GET /api/inventory`, `GET /api/locations`, `GET /api/categories`, `GET /api/ingredients`, `POST/PUT/DELETE /api/inventory`, `POST/PUT/DELETE /api/ingredients`
- [X] **Recipe browser**: list recipes with search and filters (tag, cost, time)
  - Uses `GET /api/recipes`, `GET /api/tags`
- [X] **Recipe detail**: ingredients needed vs. on hand, cost, tags, and a Cook button
  - Uses `GET /api/recipes/:id`, `POST /api/recipes/:id/cook`
- [X] **Recipe editor**: create, edit and delete recipes
  - Uses `GET /api/ingredients`, `GET /api/tags`, `GET /api/recipes/:id`, `POST /api/recipes`, `PUT /api/recipes/:id`, `DELETE /api/recipes/:id`
- [X] **Shopping list**: what to buy for selected recipes, with estimated cost
  - Uses `GET /api/shopping-list`
- [X] **Reports**: most cooked, spending by month, price history, recent cooks
  - Uses `GET /api/reports/most-cooked`, `GET /api/reports/spending`, `GET /api/reports/price-history/:ingredientId`, `GET /api/cook-log`
- [X] Show error messages from the API to the user (for example, "Not enough ingredients" when cooking fails)

---

## Backend A: Pantry and shopping

**Lookups**
- [X] `GET /api/categories`: list categories
- [X] `GET /api/locations`: list storage locations

**Ingredients**
- [X] `GET /api/ingredients`: list or search ingredients, with amount on hand
- [X] `GET /api/ingredients/:id`: one ingredient with its batches
- [X] `POST /api/ingredients`: add an ingredient
- [X] `PUT /api/ingredients/:id`: edit an ingredient
- [X] `DELETE /api/ingredients/:id`: delete an ingredient (blocked if a recipe uses it)

**Inventory**
- [X] `GET /api/inventory`: on-hand batches, by location
- [X] `POST /api/inventory`: add a purchase
- [X] `PUT /api/inventory/:id`: edit a batch
- [X] `DELETE /api/inventory/:id`: remove a batch
- [X] `GET /api/inventory/expiring`: batches expiring within N days

**Shopping**
- [X] `GET /api/shopping-list`: combined list of missing ingredients for one or more recipes, with estimated cost

---

## Backend B: Recipes, cooking, and reports

**Recipes**
- [X] `GET /api/tags`: list tags
- [X] `GET /api/recipes`: list recipes with search and filters (tag, max cost, max time)
- [X] `GET /api/recipes/:id`: one recipe with ingredients, tags and cost
- [X] `POST /api/recipes`: create a recipe with its ingredients and tags (one transaction)
- [X] `PUT /api/recipes/:id`: edit a recipe (one transaction)
- [X] `DELETE /api/recipes/:id`: delete a recipe

**Finding recipes**
- [X] `GET /api/recipes/cookable`: recipes you can make right now
- [X] `GET /api/recipes/almost`: recipes missing only 1 or 2 ingredients
- [X] `GET /api/recipes/use-it-up`: recipes that use ingredients expiring soon

**Cooking**
- [X] `POST /api/recipes/:id/cook`: cook a recipe using the `cook_recipe` procedure (fails without changes if anything is short)
- [X] `GET /api/cook-log`: recently cooked recipes

**Reports**
- [X] `GET /api/reports/most-cooked`: recipes ranked by times cooked
- [X] `GET /api/reports/spending`: spending per month
- [X] `GET /api/reports/price-history/:ingredientId`: price of each purchase over time
