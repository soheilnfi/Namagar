-- portfolios use UUID ids
ALTER TABLE alerts ALTER COLUMN portfolio_id TYPE UUID USING NULL;
