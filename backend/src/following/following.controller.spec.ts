import { Test, TestingModule } from '@nestjs/testing';
import { FollowingController } from './following.controller';

describe('FollowingController', () => {
  let controller: FollowingController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [FollowingController],
    })
      // The services and guards this class depends on are stand-ins here:
      // this test only checks that the class itself can be constructed.
      .useMocker(() => ({}))
      .compile();

    controller = module.get<FollowingController>(FollowingController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
