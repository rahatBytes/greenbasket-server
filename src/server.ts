import app from './app';
import config from './config';

app.listen(config.port, () => {
  console.log(`GreenBasket API running at ${config.serverUrl}`);
});
