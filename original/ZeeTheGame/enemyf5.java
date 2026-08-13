import greenfoot.*;
public class enemyf5 extends Actor {
    boolean deadLevel21 = false;
    GreenfootImage tombstone = new GreenfootImage("tombstone.png");
    int l21direction = 1;
    GreenfootSound alertS = new GreenfootSound("mgs.mp3");
    int speed = 2;
    alert alert = new alert();
    boolean inSight = false;
    private int alertTimer = 60;
    boolean alertTimeUp = false;
    public void act() {
        if (deadLevel21 == false){
            move(speed);
            if (getRotation() == 0) {
                l21direction = 1;
            }
            if (getRotation() == 180) {
                l21direction = 0;
            }
            if(isTouching(Endgame.class) || isTouching(Wall.class)){
                move(-2);
                turn(180);
            }
            if (isTouching(Zee.class) && Zee.stabbing == true){
                tombstone.scale(60, 60);
                setImage(tombstone);
                Zee.stabbing = false;
                deadLevel21 = true;
                setRotation(0);
                move(speed);
            }
        }

        if(l21direction == 1 && Zee.zeex > getX() && Zee.zeey > 425 && Zee.zeey < 515 && deadLevel21 == false && Zee.zeex < 1220){
            alertS.play(); // Alert sound
            speed = 0;
            getWorld().addObject(alert, getX(), getY() - 80);
            inSight = true;
        }

        if(l21direction == 0 && Zee.zeex < getX() && Zee.zeey > 425 && Zee.zeey < 515 && deadLevel21 == false && Zee.zeex > 720){
            alertS.play(); // Alert sound
            speed = 0;
            getWorld().addObject(alert, getX(), getY() - 80);
            inSight = true;
        }

        if (inSight == true) {
            if ( alertTimer > 0) {
                alertTimer--;
                if (alertTimer == 0) alertTimeUp = true;
            }
            if   (deadLevel21 == false && alertTimeUp == true){
                Greenfoot.setWorld(new Final());
            }
        }
        
        if (deadLevel21 == true) {
            inSight = false;
            getWorld().removeObject(alert);
        }
    }
    
    public enemyf5() {
        GreenfootImage image = getImage(); 
        image.scale(80, 60);
    }
}
